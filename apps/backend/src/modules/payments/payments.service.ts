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
  note: true,
  reversesId: true,
  recordedById: true,
  recordedBy: { select: { id: true, ...USER_NAME_SELECT, role: true } },
  createdAt: true,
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
  };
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
            totalAmount: true,
            payments: { select: { amount: true, direction: true } },
          },
        });
        if (!contract) throw new NotFoundException('Contract not found.');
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
            note: input.note || null,
            recordedById: BigInt(recordedById),
          },
          select: PAYMENT_SELECT,
        });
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
            note: input.note || null,
            reversesId: original.id,
            recordedById: BigInt(recordedById),
          },
          select: PAYMENT_SELECT,
        });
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
