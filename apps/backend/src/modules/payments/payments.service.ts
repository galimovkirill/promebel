import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { Prisma } from '../../generated/prisma/client';
import {
  isPrismaError,
  runSerializableTransaction,
} from '../../common/prisma-transaction';
import { paymentTotal } from '../../common/payment-total';
import type {
  CreateContractPaymentDto,
  ReverseContractPaymentDto,
} from './payments.dto';
import type { UserDto } from '../users/users.dto';
import { USER_NAME_SELECT, userDisplayName } from '../../common/user-name';

const PAYMENT_SELECT = {
  id: true,
  contractId: true,
  amount: true,
  direction: true,
  receivedAt: true,
  method: true,
  purpose: true,
  reversesId: true,
  recordedById: true,
  recordedBy: { select: { id: true, ...USER_NAME_SELECT, role: true } },
  createdAt: true,
  installmentAllocations: {
    where: { selected: true },
    take: 1,
    select: {
      scheduleItem: { select: { dueDate: true } },
    },
  },
} as const;

const SERVICES_PAYMENT_PURPOSE = 'Оплата';

type StoredPayment = Prisma.ContractPaymentGetPayload<{
  select: typeof PAYMENT_SELECT;
}>;

function publicPayment(payment: StoredPayment) {
  return {
    ...payment,
    amount: payment.amount.toFixed(2),
    recordedById: payment.recordedById.toString(),
    recordedBy: {
      id: payment.recordedBy.id.toString(),
      name: userDisplayName(payment.recordedBy),
      role: payment.recordedBy.role,
    },
    receivedAt: payment.receivedAt.toISOString(),
    createdAt: payment.createdAt.toISOString(),
    installmentDueDate:
      payment.installmentAllocations[0]?.scheduleItem.dueDate
        .toISOString()
        .slice(0, 10) ?? null,
  };
}

function allocatedAmount(
  allocations: Array<{
    amount: Prisma.Decimal;
    payment: { direction: 'receipt' | 'refund' };
  }>,
) {
  return allocations.reduce(
    (total, allocation) =>
      allocation.payment.direction === 'refund'
        ? total.minus(allocation.amount)
        : total.plus(allocation.amount),
    new Prisma.Decimal(0),
  );
}

@Injectable()
export class PaymentsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async list(contractId: string) {
    const contract = await this.prisma.contract.findUnique({
      where: { id: contractId },
      select: {
        id: true,
        payments: {
          select: PAYMENT_SELECT,
          orderBy: [{ receivedAt: 'asc' }, { createdAt: 'asc' }],
        },
      },
    });
    if (!contract) throw new NotFoundException('Contract not found.');
    return {
      data: contract.payments.map(publicPayment),
      paidAmount: paymentTotal(contract.payments).toFixed(2),
    };
  }

  async listRecipients() {
    const users = await this.prisma.user.findMany({
      where: { role: { in: ['admin', 'designer'] } },
      select: { id: true, ...USER_NAME_SELECT, role: true },
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }, { id: 'asc' }],
    });
    return {
      data: users.map((user) => ({
        id: user.id.toString(),
        name: userDisplayName(user),
        role: user.role,
      })),
    };
  }

  async create(
    contractId: string,
    input: CreateContractPaymentDto,
    currentUser: UserDto,
  ) {
    const amount = new Prisma.Decimal(input.amount);
    if (amount.isZero()) {
      throw new BadRequestException(
        'Payment amount must be greater than zero.',
      );
    }
    const recordedById =
      currentUser.role === 'admin' ? input.recordedById : currentUser.id;
    if (!recordedById) {
      throw new BadRequestException(
        'An administrator must select who received the payment.',
      );
    }
    if (
      currentUser.role === 'designer' &&
      input.recordedById &&
      input.recordedById !== currentUser.id
    ) {
      throw new BadRequestException(
        'Designers can only record payments received by themselves.',
      );
    }
    try {
      return await runSerializableTransaction(this.prisma, async (tx) => {
        const recipient = await tx.user.findUnique({
          where: { id: BigInt(recordedById) },
          select: { role: true },
        });
        if (!recipient || !['admin', 'designer'].includes(recipient.role)) {
          throw new BadRequestException(
            'The payment recipient must be an administrator or designer.',
          );
        }
        const contract = await tx.contract.findUnique({
          where: { id: contractId },
          select: {
            kind: true,
            order: {
              select: {
                showroomId: true,
                showroom: { select: { paymentUrl: true } },
              },
            },
            paymentScheme: true,
            totalAmount: true,
            requiredPrepayment: true,
            payments: {
              select: {
                id: true,
                amount: true,
                direction: true,
                purpose: true,
                reversal: { select: { id: true } },
              },
            },
            installmentPlan: {
              include: {
                scheduleItems: {
                  orderBy: { sequence: 'asc' },
                  include: {
                    allocations: {
                      select: {
                        amount: true,
                        payment: { select: { direction: true } },
                      },
                    },
                  },
                },
              },
            },
          },
        });
        if (!contract) throw new NotFoundException('Contract not found.');
        if (input.method === 'QR-код') {
          if (!contract.order.showroomId) {
            throw new BadRequestException(
              'У заказа не указан салон. Укажите салон в заказе для оплаты по QR-коду.',
            );
          }
          if (!contract.order.showroom?.paymentUrl) {
            throw new BadRequestException(
              'У салона не указана ссылка на оплату. Выберите другой способ оплаты или обратитесь к администратору.',
            );
          }
        }
        if (contract.kind !== 'services' && !input.purpose) {
          throw new BadRequestException(
            'A payment purpose is required for furniture and mattress contracts.',
          );
        }
        if (
          contract.kind === 'furniture' &&
          contract.paymentScheme === 'installment' &&
          input.purpose === 'Доплата'
        ) {
          throw new BadRequestException(
            'Installment contracts require schedule payments after prepayment.',
          );
        }
        const installmentPurpose = input.purpose === 'Рассрочка';
        const paidPrepayment = contract.payments.reduce(
          (total, payment) =>
            payment.direction === 'receipt' &&
            payment.purpose === 'Предоплата' &&
            !payment.reversal
              ? total.plus(payment.amount)
              : total,
          new Prisma.Decimal(0),
        );
        const prepaymentRemaining = Prisma.Decimal.max(
          contract.requiredPrepayment.minus(paidPrepayment),
          0,
        );
        if (input.purpose === 'Предоплата') {
          if (prepaymentRemaining.isZero()) {
            throw new ConflictException(
              'The required prepayment is already fully paid.',
            );
          }
          if (amount.greaterThan(prepaymentRemaining)) {
            throw new BadRequestException(
              'Prepayment cannot exceed the remaining required prepayment.',
            );
          }
        }
        if (
          (input.purpose === 'Доплата' || installmentPurpose) &&
          !prepaymentRemaining.isZero()
        ) {
          throw new BadRequestException(
            'The required prepayment must be fully paid before additional or installment payments.',
          );
        }
        if (installmentPurpose) {
          if (
            contract.kind !== 'furniture' ||
            contract.paymentScheme !== 'installment' ||
            !contract.installmentPlan?.firstPaymentDate
          ) {
            throw new BadRequestException(
              'Installment payments require a generated installment schedule.',
            );
          }
          if (!input.installmentScheduleItemId) {
            throw new BadRequestException(
              'Select an installment schedule payment.',
            );
          }
        } else if (input.installmentScheduleItemId) {
          throw new BadRequestException(
            'A schedule payment can only be selected for installment purpose.',
          );
        }
        if (
          paymentTotal(contract.payments)
            .plus(amount)
            .greaterThan(contract.totalAmount)
        ) {
          throw new BadRequestException(
            'Payment cannot exceed the remaining contract balance.',
          );
        }
        const payment = await tx.contractPayment.create({
          data: {
            id: randomUUID(),
            contractId,
            amount,
            direction: 'receipt',
            receivedAt: new Date(input.receivedAt),
            method: input.method || null,
            purpose:
              contract.kind === 'services'
                ? SERVICES_PAYMENT_PURPOSE
                : input.purpose || null,
            recordedById: BigInt(recordedById),
          },
          select: PAYMENT_SELECT,
        });
        if (installmentPurpose) {
          const schedule = contract.installmentPlan!.scheduleItems;
          const selected = schedule.find(
            (item) => item.id === input.installmentScheduleItemId,
          );
          if (!selected) {
            throw new BadRequestException(
              'Invalid installment schedule payment.',
            );
          }
          const balances = new Map(
            schedule.map((item) => [
              item.id,
              Prisma.Decimal.max(
                item.amount.minus(allocatedAmount(item.allocations)),
                0,
              ),
            ]),
          );
          if (balances.get(selected.id)!.isZero()) {
            throw new ConflictException(
              'The selected installment is already fully paid.',
            );
          }
          const nextInstallment = schedule.find(
            (item) => !balances.get(item.id)!.isZero(),
          );
          if (!nextInstallment || selected.id !== nextInstallment.id) {
            throw new BadRequestException(
              'Installment payments must be recorded in schedule order.',
            );
          }
          if (amount.lessThan(balances.get(nextInstallment.id)!)) {
            throw new BadRequestException(
              'Payment amount cannot be less than the required installment amount.',
            );
          }
          const totalRemaining = [...balances.values()].reduce(
            (total, balance) => total.plus(balance),
            new Prisma.Decimal(0),
          );
          if (amount.greaterThan(totalRemaining)) {
            throw new BadRequestException(
              'Payment cannot exceed the remaining installment balance.',
            );
          }
          let remaining = amount;
          const allocationInputs: Array<{
            paymentId: string;
            scheduleItemId: string;
            amount: Prisma.Decimal;
            selected: boolean;
          }> = [];
          const allocate = (itemId: string, selectedAllocation: boolean) => {
            const balance = balances.get(itemId)!;
            if (remaining.isZero() || balance.isZero()) return;
            const allocation = Prisma.Decimal.min(remaining, balance);
            allocationInputs.push({
              paymentId: payment.id,
              scheduleItemId: itemId,
              amount: allocation,
              selected: selectedAllocation,
            });
            remaining = remaining.minus(allocation);
          };
          allocate(selected.id, true);
          for (const item of [...schedule].reverse()) {
            if (item.id !== selected.id) allocate(item.id, false);
          }
          await tx.installmentPaymentAllocation.createMany({
            data: allocationInputs,
          });
          const stored = await tx.contractPayment.findUniqueOrThrow({
            where: { id: payment.id },
            select: PAYMENT_SELECT,
          });
          return publicPayment(stored);
        }
        return publicPayment(payment);
      });
    } catch (error) {
      if (isPrismaError(error, 'P2034')) {
        throw new ConflictException(
          'Payment balance changed concurrently. Try again.',
        );
      }
      throw error;
    }
  }

  async reverse(
    paymentId: string,
    input: ReverseContractPaymentDto,
    recordedById: string,
  ) {
    try {
      return await runSerializableTransaction(this.prisma, async (tx) => {
        const original = await tx.contractPayment.findUnique({
          where: { id: paymentId },
          select: {
            id: true,
            contractId: true,
            amount: true,
            direction: true,
            reversal: { select: { id: true } },
            installmentAllocations: {
              select: {
                scheduleItemId: true,
                amount: true,
                selected: true,
              },
            },
          },
        });
        if (!original) throw new NotFoundException('Payment not found.');
        if (original.direction !== 'receipt') {
          throw new BadRequestException('Only receipts can be reversed.');
        }
        if (original.reversal) {
          throw new ConflictException('Payment has already been reversed.');
        }
        const refund = await tx.contractPayment.create({
          data: {
            id: randomUUID(),
            contractId: original.contractId,
            amount: original.amount,
            direction: 'refund',
            receivedAt: new Date(input.receivedAt),
            purpose: 'Payment reversal',
            reversesId: original.id,
            recordedById: BigInt(recordedById),
          },
          select: PAYMENT_SELECT,
        });
        if (original.installmentAllocations.length > 0) {
          await tx.installmentPaymentAllocation.createMany({
            data: original.installmentAllocations.map((allocation) => ({
              paymentId: refund.id,
              scheduleItemId: allocation.scheduleItemId,
              amount: allocation.amount,
              selected: allocation.selected,
            })),
          });
          const stored = await tx.contractPayment.findUniqueOrThrow({
            where: { id: refund.id },
            select: PAYMENT_SELECT,
          });
          return publicPayment(stored);
        }
        return publicPayment(refund);
      });
    } catch (error) {
      if (isPrismaError(error, 'P2002')) {
        throw new ConflictException('Payment has already been reversed.');
      }
      if (isPrismaError(error, 'P2034')) {
        throw new ConflictException('Payment changed concurrently. Try again.');
      }
      throw error;
    }
  }
}
