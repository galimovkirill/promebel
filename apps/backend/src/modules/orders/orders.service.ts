import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { PrismaService } from '../../prisma/prisma.service';
import { USER_NAME_SELECT, userDisplayName } from '../../common/user-name';
import { Prisma } from '../../generated/prisma/client';
import { runSerializableTransaction } from '../../common/prisma-transaction';
import { paymentTotal } from '../../common/payment-total';
import { DocumentStorageService } from '../documents/document-storage.service';
import { AttachmentStorageService } from '../attachments/attachment-storage.service';
import { normalizePhone } from '../../common/phone';
import {
  buildInstallmentSchedule,
  firstInstallmentDate,
} from '../../common/installment-schedule';
import { CUSTOMER_SELECT } from '../customers/customers.service';
import { ORDER_INCLUDE, publicOrder } from './order.presenter';
import type {
  CreateOrderDto,
  ListOrdersDto,
  MattressInputDto,
  UpdateOrderDto,
} from './orders.dto';

type Transaction = Parameters<Parameters<PrismaService['$transaction']>[0]>[0];

function assertContractCanBeRemoved(contract: {
  issuedAt: Date | null;
  mandatoryIssuedAt: Date | null;
  payments: Array<unknown>;
}) {
  if (contract.issuedAt || contract.mandatoryIssuedAt) {
    throw new ConflictException('Issued contracts cannot be deleted.');
  }
  if (contract.payments.length > 0) {
    throw new ConflictException(
      'Contracts with recorded payments cannot be deleted.',
    );
  }
}

function assertTotalCoversPayments(
  totalAmount: Prisma.Decimal,
  payments: Array<{
    amount: Prisma.Decimal;
  }>,
) {
  if (totalAmount.lessThan(paymentTotal(payments))) {
    throw new ConflictException(
      'Contract total cannot be less than the recorded paid amount.',
    );
  }
}

function buildHistoricalInstallmentAllocations(
  schedule: Array<{ id: string; amount: Prisma.Decimal }>,
  payments: Array<{
    id: string;
    amount: Prisma.Decimal;
    purpose: string | null;
  }>,
) {
  const balances = new Map(schedule.map((item) => [item.id, item.amount]));
  const allocations: Prisma.InstallmentPaymentAllocationCreateManyInput[] = [];

  for (const payment of payments) {
    let remaining = payment.amount;
    const selected = schedule.find((item) => !balances.get(item.id)!.isZero());
    const totalRemaining = [...balances.values()].reduce(
      (total, balance) => total.plus(balance),
      new Prisma.Decimal(0),
    );
    if (!selected || remaining.greaterThan(totalRemaining)) {
      throw new ConflictException(
        'Legacy payment history cannot be reconciled with the installment schedule.',
      );
    }
    const allocate = (item: (typeof schedule)[number], isSelected: boolean) => {
      const balance = balances.get(item.id)!;
      if (remaining.isZero() || balance.isZero()) return;
      const amount = Prisma.Decimal.min(remaining, balance);
      allocations.push({
        paymentId: payment.id,
        scheduleItemId: item.id,
        amount,
        selected: isSelected,
      });
      balances.set(item.id, balance.minus(amount));
      remaining = remaining.minus(amount);
    };
    allocate(selected, true);
    for (const item of [...schedule].reverse()) {
      if (item.id !== selected.id) allocate(item, false);
    }
  }

  return allocations;
}

function currentMoscowDate() {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Europe/Moscow',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((value) => value.type === type)?.value;
  return new Date(
    `${part('year')}-${part('month')}-${part('day')}T00:00:00.000Z`,
  );
}

function customerSnapshot(
  customer: Prisma.CustomerGetPayload<{
    select: typeof CUSTOMER_SELECT;
  }> | null,
  address: string | null,
): Prisma.InputJsonValue {
  if (!customer) return { address };
  if (customer.type === 'legalEntity') {
    return {
      type: customer.type,
      id: customer.id,
      legalName: customer.legalName,
      inn: customer.inn,
      kpp: customer.kpp,
      ogrn: customer.ogrn,
      bik: customer.bik,
      settlementAccount: customer.settlementAccount,
      bankName: customer.bankName,
      directorName: customer.directorName,
      address,
    } as Prisma.InputJsonValue;
  }
  return {
    type: customer.type,
    id: customer.id,
    firstName: customer.firstName,
    lastName: customer.lastName,
    middleName: customer.middleName,
    phoneNumber: customer.phoneNumber,
    email: customer.email,
    passportNumber: customer.passportNumber,
    passportIssuedBy: customer.passportIssuedBy,
    address,
  } as Prisma.InputJsonValue;
}

function jsonEquals(left: Prisma.JsonValue, right: Prisma.InputJsonValue) {
  return isDeepStrictEqual(left, right);
}

type ResolvedMattress = MattressInputDto & {
  modelName: string | null;
  modelDescription: string | null;
};
type NormalizedMattress = ResolvedMattress & { key: string };
function mattressKey(value: {
  catalogueVariantId?: string | null;
  modelName?: string | null;
  series: string;
  widthMm: number;
  lengthMm: number;
  cover: string;
}) {
  return (
    value.catalogueVariantId?.toLowerCase() ??
    [
      value.series.toLocaleLowerCase('en-US'),
      value.modelName?.toLocaleLowerCase('en-US') ?? '',
      value.widthMm,
      value.lengthMm,
      value.cover.toLocaleLowerCase('en-US'),
    ].join('|')
  );
}
function normalizeMattresses(input: ResolvedMattress[] | undefined) {
  if (input === undefined) return undefined;
  const grouped = new Map<string, NormalizedMattress>();
  for (const mattress of input) {
    const normalized = {
      ...mattress,
      series: mattress.series.trim(),
      cover: mattress.cover.trim(),
    };
    const key = mattressKey(normalized);
    const existing = grouped.get(key);
    if (!existing) {
      grouped.set(key, { ...normalized, key });
      continue;
    }
    if (
      existing.unitPrice !== normalized.unitPrice ||
      existing.requiredPrepayment !== normalized.requiredPrepayment
    ) {
      throw new BadRequestException(
        'Identical mattresses must use the same price and prepayment.',
      );
    }
    if (existing.id && normalized.id && existing.id !== normalized.id) {
      throw new BadRequestException(
        'Identical mattresses must be combined into one contract.',
      );
    }
    existing.quantity += normalized.quantity;
    existing.id ??= normalized.id;
  }
  return [...grouped.values()];
}

function installmentPaymentOrderConditions(query: ListOrdersDto) {
  const conditions: Prisma.Sql[] = [];
  if (query.number) {
    conditions.push(Prisma.sql`
      EXISTS (
        SELECT 1
        FROM contracts AS number_contract
        WHERE number_contract.order_id = order_row.id
          AND number_contract.number ILIKE ${`%${query.number}%`}
      )
    `);
  }
  if (query.customerId) {
    conditions.push(
      Prisma.sql`order_row.customer_id = ${query.customerId}::uuid`,
    );
  }
  if (query.showroomId) {
    conditions.push(
      Prisma.sql`order_row.showroom_id = ${query.showroomId}::uuid`,
    );
  }
  if (query.createdById) {
    conditions.push(
      Prisma.sql`order_row.created_by_id = ${query.createdById}::bigint`,
    );
  }
  if (query.hasInstallment !== undefined) {
    const installmentExists = Prisma.sql`
      EXISTS (
        SELECT 1
        FROM contracts AS installment_contract
        WHERE installment_contract.order_id = order_row.id
          AND installment_contract.kind = 'furniture'
          AND installment_contract.payment_scheme = 'installment'
      )
    `;
    conditions.push(
      query.hasInstallment
        ? installmentExists
        : Prisma.sql`NOT (${installmentExists})`,
    );
  }
  if (query.orderDateFrom) {
    conditions.push(
      Prisma.sql`order_row.order_date >= ${query.orderDateFrom}::date`,
    );
  }
  if (query.orderDateTo) {
    conditions.push(
      Prisma.sql`order_row.order_date <= ${query.orderDateTo}::date`,
    );
  }
  if (query.deliveryDateFrom) {
    conditions.push(
      Prisma.sql`order_row.delivery_date_to >= ${query.deliveryDateFrom}::date`,
    );
  }
  if (query.deliveryDateTo) {
    conditions.push(
      Prisma.sql`order_row.delivery_date_from <= ${query.deliveryDateTo}::date`,
    );
  }
  conditions.push(Prisma.sql`
    EXISTS (
      SELECT 1
      FROM installment_schedule_items AS schedule_item
      INNER JOIN contracts AS payment_contract
        ON payment_contract.id = schedule_item.contract_id
      WHERE payment_contract.order_id = order_row.id
        AND payment_contract.kind = 'furniture'
        AND payment_contract.payment_scheme = 'installment'
        ${
          query.installmentPaymentDateFrom
            ? Prisma.sql`AND schedule_item.due_date >= ${query.installmentPaymentDateFrom}::date`
            : Prisma.empty
        }
        ${
          query.installmentPaymentDateTo
            ? Prisma.sql`AND schedule_item.due_date <= ${query.installmentPaymentDateTo}::date`
            : Prisma.empty
        }
        AND schedule_item.amount > COALESCE((
          SELECT SUM(allocation.amount)
          FROM installment_payment_allocations AS allocation
          WHERE allocation.schedule_item_id = schedule_item.id
        ), 0)
    )
  `);
  return Prisma.join(conditions, ' AND ');
}

@Injectable()
export class OrdersService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(DocumentStorageService)
    private readonly documentStorage: DocumentStorageService,
    @Inject(AttachmentStorageService)
    private readonly attachmentStorage: AttachmentStorageService,
  ) {}

  async list(query: ListOrdersDto) {
    if (
      query.orderDateFrom &&
      query.orderDateTo &&
      query.orderDateFrom > query.orderDateTo
    ) {
      throw new BadRequestException(
        'Order date range start cannot be later than its end.',
      );
    }
    if (
      query.deliveryDateFrom &&
      query.deliveryDateTo &&
      query.deliveryDateFrom > query.deliveryDateTo
    ) {
      throw new BadRequestException(
        'Дата начала фильтра доставки не может быть позже даты окончания.',
      );
    }
    if (
      query.installmentPaymentDateFrom &&
      query.installmentPaymentDateTo &&
      query.installmentPaymentDateFrom > query.installmentPaymentDateTo
    ) {
      throw new BadRequestException(
        'Installment payment date range start cannot be later than its end.',
      );
    }
    if (query.installmentPaymentDateFrom || query.installmentPaymentDateTo) {
      return this.listByInstallmentPaymentDate(query);
    }
    const contractFilters: Prisma.OrderWhereInput[] = [
      ...(query.number
        ? [
            {
              contracts: {
                some: {
                  number: { contains: query.number, mode: 'insensitive' },
                },
              },
            } satisfies Prisma.OrderWhereInput,
          ]
        : []),
      ...(query.hasInstallment !== undefined
        ? [
            {
              contracts: query.hasInstallment
                ? { some: { kind: 'furniture', paymentScheme: 'installment' } }
                : { none: { kind: 'furniture', paymentScheme: 'installment' } },
            } satisfies Prisma.OrderWhereInput,
          ]
        : []),
    ];
    const where: Prisma.OrderWhereInput = {
      ...(contractFilters.length > 0 ? { AND: contractFilters } : {}),
      ...(query.customerId ? { customerId: query.customerId } : {}),
      ...(query.showroomId ? { showroomId: query.showroomId } : {}),
      ...(query.createdById ? { createdById: BigInt(query.createdById) } : {}),
      ...(query.deliveryDateFrom
        ? {
            deliveryDateTo: {
              gte: new Date(`${query.deliveryDateFrom}T00:00:00.000Z`),
            },
          }
        : {}),
      ...(query.deliveryDateTo
        ? {
            deliveryDateFrom: {
              lte: new Date(`${query.deliveryDateTo}T00:00:00.000Z`),
            },
          }
        : {}),
      ...(query.orderDateFrom || query.orderDateTo
        ? {
            orderDate: {
              ...(query.orderDateFrom
                ? { gte: new Date(`${query.orderDateFrom}T00:00:00.000Z`) }
                : {}),
              ...(query.orderDateTo
                ? { lte: new Date(`${query.orderDateTo}T00:00:00.000Z`) }
                : {}),
            },
          }
        : {}),
    };
    const [orders, total] = await this.prisma.$transaction([
      this.prisma.order.findMany({
        where,
        include: ORDER_INCLUDE,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.order.count({ where }),
    ]);
    return {
      data: orders.map(publicOrder),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  private async listByInstallmentPaymentDate(query: ListOrdersDto) {
    return runSerializableTransaction(this.prisma, async (transaction) => {
      const conditions = installmentPaymentOrderConditions(query);
      const offset = (query.page - 1) * query.pageSize;
      const page = await transaction.$queryRaw<Array<{ id: string }>>(
        Prisma.sql`
          SELECT order_row.id
          FROM orders AS order_row
          WHERE ${conditions}
          ORDER BY order_row.created_at DESC, order_row.id DESC
          OFFSET ${offset}
          LIMIT ${query.pageSize}
        `,
      );
      const [{ total }] = await transaction.$queryRaw<
        Array<{ total: number }>
      >(Prisma.sql`
        SELECT COUNT(*)::integer AS total
        FROM orders AS order_row
        WHERE ${conditions}
      `);
      const orders =
        page.length === 0
          ? []
          : await transaction.order.findMany({
              where: { id: { in: page.map((order) => order.id) } },
              include: ORDER_INCLUDE,
              orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            });
      return {
        data: orders.map(publicOrder),
        total,
        page: query.page,
        pageSize: query.pageSize,
      };
    });
  }

  async filterOptions() {
    const [customers, showrooms, creators] = await this.prisma.$transaction([
      this.prisma.customer.findMany({
        where: { orders: { some: {} } },
        select: {
          id: true,
          type: true,
          legalName: true,
          lastName: true,
          firstName: true,
          middleName: true,
        },
        orderBy: [
          { type: 'asc' },
          { legalName: 'asc' },
          { lastName: 'asc' },
          { firstName: 'asc' },
          { middleName: 'asc' },
          { id: 'asc' },
        ],
      }),
      this.prisma.showroom.findMany({
        where: { orders: { some: {} } },
        select: { id: true, code: true, name: true, isActive: true },
        orderBy: [{ isActive: 'desc' }, { name: 'asc' }, { id: 'asc' }],
      }),
      this.prisma.user.findMany({
        where: { createdOrders: { some: {} } },
        select: { id: true, ...USER_NAME_SELECT },
        orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }, { id: 'asc' }],
      }),
    ]);
    return {
      customers: customers.map((customer) => ({
        id: customer.id,
        name:
          customer.type === 'legalEntity'
            ? customer.legalName!
            : [customer.lastName, customer.firstName, customer.middleName]
                .filter(Boolean)
                .join(' '),
      })),
      showrooms,
      creators: creators.map((creator) => ({
        id: creator.id.toString(),
        name: userDisplayName(creator),
      })),
    };
  }

  async create(input: CreateOrderDto, createdById: string) {
    return this.save(input, undefined, createdById);
  }

  async update(id: string, input: UpdateOrderDto) {
    return this.save(input, id);
  }

  async generateInstallmentSchedule(id: string) {
    return runSerializableTransaction(this.prisma, async (tx) => {
      const order = await tx.order.findUnique({
        where: { id },
        select: {
          orderDate: true,
          contracts: {
            where: { kind: 'furniture', paymentScheme: 'installment' },
            select: {
              id: true,
              requiredPrepayment: true,
              payments: {
                orderBy: [
                  { receivedAt: 'asc' },
                  { createdAt: 'asc' },
                  { id: 'asc' },
                ],
                select: {
                  id: true,
                  amount: true,
                  purpose: true,
                },
              },
              installmentPlan: {
                include: { scheduleItems: { select: { id: true }, take: 1 } },
              },
            },
          },
        },
      });
      if (!order) throw new NotFoundException('Order not found.');
      const contract = order.contracts[0];
      const plan = contract?.installmentPlan;
      if (!contract || !plan) {
        throw new BadRequestException(
          'Order does not have an installment plan.',
        );
      }
      if (plan.firstPaymentDate || plan.scheduleItems.length > 0) {
        throw new ConflictException('Installment schedule already exists.');
      }
      const schedule = buildInstallmentSchedule(
        contract.id,
        order.orderDate,
        plan.period,
        plan.financedAmount,
        plan.monthlyPayment,
      );
      const activeReceipts = contract.payments;
      const paidPrepayment = activeReceipts
        .filter((payment) => payment.purpose === 'Предоплата')
        .reduce(
          (total, payment) => total.plus(payment.amount),
          new Prisma.Decimal(0),
        );
      const financedReceipts = activeReceipts.filter(
        (payment) => payment.purpose === 'Доплата',
      );
      if (
        paidPrepayment.greaterThan(contract.requiredPrepayment) ||
        activeReceipts.some(
          (payment) =>
            payment.purpose !== 'Предоплата' && payment.purpose !== 'Доплата',
        )
      ) {
        throw new ConflictException(
          'Legacy payment history cannot be reconciled with the installment schedule.',
        );
      }
      const allocations = buildHistoricalInstallmentAllocations(
        schedule,
        financedReceipts,
      );
      await tx.installmentPlan.update({
        where: { contractId: contract.id },
        data: {
          firstPaymentDate: firstInstallmentDate(order.orderDate),
        },
      });
      await tx.installmentScheduleItem.createMany({ data: schedule });
      if (allocations.length > 0) {
        await tx.installmentPaymentAllocation.createMany({
          data: allocations,
        });
      }
      const updated = await tx.order.findUniqueOrThrow({
        where: { id },
        include: ORDER_INCLUDE,
      });
      return publicOrder(updated);
    });
  }

  async delete(id: string) {
    try {
      const references = await runSerializableTransaction(
        this.prisma,
        async (tx) => {
          const order = await tx.order.findUnique({
            where: { id },
            select: {
              contracts: {
                select: {
                  payments: { select: { id: true }, take: 1 },
                  documents: { select: { storageReference: true } },
                },
              },
              attachments: { select: { storageReference: true } },
            },
          });
          if (!order) throw new NotFoundException('Order not found.');
          if (
            order.contracts.some((contract) => contract.payments.length > 0)
          ) {
            throw new ConflictException(
              'Orders with recorded payments cannot be deleted.',
            );
          }
          await tx.order.delete({ where: { id } });
          return {
            documents: order.contracts.flatMap((contract) =>
              contract.documents.map((document) => document.storageReference),
            ),
            attachments: order.attachments.map(
              (attachment) => attachment.storageReference,
            ),
          };
        },
      );
      await Promise.all([
        this.documentStorage.deleteMany(references.documents),
        this.attachmentStorage.deleteMany(references.attachments),
      ]);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      )
        throw new NotFoundException('Order not found.');
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2034'
      ) {
        throw new ConflictException(
          'Order payments changed. Reload before deleting.',
        );
      }
      throw error;
    }
  }

  private async syncMattresses(
    tx: Transaction,
    orderId: string,
    baseNumber: string,
    contractDate: Date,
    snapshot: Prisma.InputJsonValue,
    input: MattressInputDto[] | undefined,
  ) {
    if (input === undefined) return;
    const existing = await tx.contract.findMany({
      where: { orderId, kind: 'mattress' },
      include: {
        mattressDetails: true,
        payments: { select: { amount: true } },
      },
      orderBy: { sequence: 'asc' },
    });
    const byId = new Map(existing.map((contract) => [contract.id, contract]));
    const resolved: ResolvedMattress[] = [];
    for (const item of input) {
      const prior = item.id ? byId.get(item.id) : undefined;
      if (item.id && !prior)
        throw new BadRequestException('Invalid mattress contract assignment.');
      const saved = prior?.mattressDetails;
      if (
        saved &&
        (!item.catalogueVariantId ||
          item.catalogueVariantId.toLowerCase() === saved.catalogueVariantId)
      ) {
        // Catalogue edits/archiving never rewrite an agreed contract snapshot.
        if (saved.modelName !== null) {
          if (!saved.unitPrice.equals(item.unitPrice))
            throw new ConflictException(
              'Цена сохранённого матраса недоступна для ручного изменения.',
            );
          resolved.push({
            ...item,
            series: saved.series,
            widthMm: saved.widthMm,
            lengthMm: saved.lengthMm,
            cover: saved.cover,
            catalogueVariantId: saved.catalogueVariantId ?? undefined,
            modelName: saved.modelName,
            modelDescription: saved.modelDescription,
            unitPrice: saved.unitPrice.toFixed(2),
          });
        } else {
          // Historical contracts predate the catalogue and remain editable via API.
          resolved.push({ ...item, modelName: null, modelDescription: null });
        }
        continue;
      }
      if (!item.catalogueVariantId)
        throw new BadRequestException('Выберите матрас из каталога.');
      const variant = await tx.mattressVariant.findFirst({
        where: {
          id: item.catalogueVariantId,
          isActive: true,
          cover: { isActive: true },
          model: { isActive: true, series: { isActive: true } },
        },
        include: { cover: true, model: { include: { series: true } } },
      });
      if (!variant)
        throw new BadRequestException(
          'Выбранный матрас больше недоступен. Обновите каталог и выберите другой вариант.',
        );
      if (!variant.unitPrice.equals(item.unitPrice))
        throw new ConflictException(
          'Цена матраса изменилась. Обновите каталог и выберите вариант повторно.',
        );
      resolved.push({
        ...item,
        catalogueVariantId: variant.id,
        series: variant.model.series.name,
        modelName: variant.model.name,
        modelDescription: variant.model.description,
        widthMm: variant.widthMm,
        lengthMm: variant.lengthMm,
        cover: variant.cover.name,
        unitPrice: variant.unitPrice.toFixed(2),
      });
    }
    const mattresses = normalizeMattresses(resolved)!;
    const byKey = new Map(
      existing.flatMap((contract) =>
        contract.mattressDetails
          ? [[mattressKey(contract.mattressDetails), contract] as const]
          : [],
      ),
    );
    const retained = new Set<string>();
    let nextSequence =
      existing.reduce(
        (maximum, contract) => Math.max(maximum, contract.sequence),
        0,
      ) + 1;
    for (const mattress of mattresses) {
      const match = mattress.id
        ? byId.get(mattress.id)
        : byKey.get(mattress.key);
      if (mattress.id && !match) {
        throw new BadRequestException('Invalid mattress contract assignment.');
      }
      const sequence = match?.sequence ?? nextSequence++;
      const number = `${baseNumber}/М-${sequence}`;
      if (Array.from(number).length > 255) {
        throw new BadRequestException(
          'Invalid final mattress contract number.',
        );
      }
      const unitPrice = new Prisma.Decimal(mattress.unitPrice);
      const totalAmount = unitPrice.times(mattress.quantity);
      const requiredPrepayment = new Prisma.Decimal(
        mattress.requiredPrepayment,
      );
      if (totalAmount.greaterThan('9999999999.99')) {
        throw new BadRequestException('Mattress contract total is too large.');
      }
      if (requiredPrepayment.greaterThan(totalAmount)) {
        throw new BadRequestException(
          'Mattress prepayment cannot exceed its contract total.',
        );
      }
      if (match) assertTotalCoversPayments(totalAmount, match.payments);
      const changed = match
        ? (() => {
            const details = match.mattressDetails;
            return !(
              match.number === number &&
              match.contractDate.getTime() === contractDate.getTime() &&
              match.totalAmount.equals(totalAmount) &&
              match.requiredPrepayment.equals(requiredPrepayment) &&
              jsonEquals(match.customerSnapshot, snapshot) &&
              details?.catalogueVariantId ===
                (mattress.catalogueVariantId ?? null) &&
              details.modelName === mattress.modelName &&
              details.modelDescription === mattress.modelDescription &&
              details.series === mattress.series &&
              details.widthMm === mattress.widthMm &&
              details.lengthMm === mattress.lengthMm &&
              details.cover === mattress.cover &&
              details.quantity === mattress.quantity &&
              details.unitPrice.equals(unitPrice)
            );
          })()
        : true;
      const contractId = match?.id ?? randomUUID();
      if (match) {
        await tx.contract.update({
          where: { id: contractId },
          data: {
            number,
            contractDate,
            totalAmount,
            requiredPrepayment,
            customerSnapshot: snapshot,
            ...(changed ? { issuedAt: null, mandatoryIssuedAt: null } : {}),
            version: { increment: 1 },
          },
        });
        await tx.mattressContractDetails.update({
          where: { contractId },
          data: {
            catalogueVariantId: mattress.catalogueVariantId ?? null,
            modelName: mattress.modelName,
            modelDescription: mattress.modelDescription,
            series: mattress.series,
            widthMm: mattress.widthMm,
            lengthMm: mattress.lengthMm,
            cover: mattress.cover,
            quantity: mattress.quantity,
            unitPrice,
          },
        });
      } else {
        await tx.contract.create({
          data: {
            id: contractId,
            orderId,
            kind: 'mattress',
            sequence,
            number,
            contractDate,
            totalAmount,
            requiredPrepayment,
            paymentScheme: 'regular',
            customerSnapshot: snapshot,
            mattressDetails: {
              create: {
                catalogueVariantId: mattress.catalogueVariantId ?? null,
                modelName: mattress.modelName,
                modelDescription: mattress.modelDescription,
                series: mattress.series,
                widthMm: mattress.widthMm,
                lengthMm: mattress.lengthMm,
                cover: mattress.cover,
                quantity: mattress.quantity,
                unitPrice,
              },
            },
          },
        });
      }
      retained.add(contractId);
    }
    const removed = existing.filter((contract) => !retained.has(contract.id));
    for (const contract of removed) assertContractCanBeRemoved(contract);
    if (removed.length) {
      await tx.contract.deleteMany({
        where: { id: { in: removed.map((contract) => contract.id) } },
      });
    }
  }

  private async syncCoreContracts(
    tx: Transaction,
    orderId: string,
    contractNumber: string,
    serviceContractNumber: string,
    contractDate: Date,
    snapshot: Prisma.InputJsonValue,
    hasFurniture: boolean,
    productCost: Prisma.Decimal,
    prepayment: Prisma.Decimal,
    hasInstallment: boolean,
    installmentPeriod: number | null,
    installmentSum: Prisma.Decimal | null,
    installmentMonthlyPayment: Prisma.Decimal | null,
    deliveryCost: Prisma.Decimal,
    assemblyCost: Prisma.Decimal,
    productionDaysChanged: boolean,
  ) {
    const existingFurniture = await tx.contract.findFirst({
      where: { orderId, kind: 'furniture' },
      include: {
        installmentPlan: { include: { scheduleItems: true } },
        payments: {
          select: {
            amount: true,
            purpose: true,
            installmentAllocations: { select: { scheduleItemId: true } },
          },
        },
      },
    });
    if (!hasFurniture) {
      if (existingFurniture) {
        assertContractCanBeRemoved(existingFurniture);
        await tx.contract.delete({ where: { id: existingFurniture.id } });
      }
    } else {
      if (existingFurniture) {
        assertTotalCoversPayments(productCost, existingFurniture.payments);
      }
      const scheme = hasInstallment ? 'installment' : 'regular';
      const plan = existingFurniture?.installmentPlan;
      const installmentTermsChanged = existingFurniture
        ? !(
            existingFurniture.contractDate.getTime() ===
              contractDate.getTime() &&
            existingFurniture.totalAmount.equals(productCost) &&
            existingFurniture.requiredPrepayment.equals(prepayment) &&
            existingFurniture.paymentScheme === scheme &&
            ((!hasInstallment && !plan) ||
              (hasInstallment &&
                plan?.period === installmentPeriod &&
                plan.financedAmount.equals(installmentSum!) &&
                plan.monthlyPayment.equals(installmentMonthlyPayment!)))
          )
        : true;
      const furnitureChanged = existingFurniture
        ? !(
            existingFurniture.number === contractNumber &&
            existingFurniture.contractDate.getTime() ===
              contractDate.getTime() &&
            existingFurniture.totalAmount.equals(productCost) &&
            existingFurniture.requiredPrepayment.equals(prepayment) &&
            existingFurniture.paymentScheme === scheme &&
            jsonEquals(existingFurniture.customerSnapshot, snapshot) &&
            ((!hasInstallment && !plan) ||
              (hasInstallment &&
                plan?.period === installmentPeriod &&
                plan.financedAmount.equals(installmentSum!) &&
                plan.monthlyPayment.equals(installmentMonthlyPayment!)))
          ) || productionDaysChanged
        : true;
      const furniture = await tx.contract.upsert({
        where: {
          orderId_kind_sequence: { orderId, kind: 'furniture', sequence: 1 },
        },
        create: {
          id: randomUUID(),
          orderId,
          kind: 'furniture',
          sequence: 1,
          number: contractNumber,
          contractDate,
          totalAmount: productCost,
          requiredPrepayment: prepayment,
          paymentScheme: hasInstallment ? 'installment' : 'regular',
          customerSnapshot: snapshot,
        },
        update: !furnitureChanged
          ? {}
          : {
              number: contractNumber,
              contractDate,
              totalAmount: productCost,
              requiredPrepayment: prepayment,
              paymentScheme: hasInstallment ? 'installment' : 'regular',
              customerSnapshot: snapshot,
              issuedAt: null,
              mandatoryIssuedAt: null,
              version: { increment: 1 },
            },
        select: { id: true },
      });
      if (installmentTermsChanged && hasInstallment) {
        if (
          existingFurniture?.payments.some(
            (payment) =>
              payment.purpose === 'Рассрочка' ||
              payment.installmentAllocations.length > 0,
          )
        ) {
          throw new ConflictException(
            'Installment schedule cannot be changed after an installment payment.',
          );
        }
        const generateSchedule = !plan || plan.firstPaymentDate !== null;
        if (generateSchedule && plan?.scheduleItems.length) {
          await tx.installmentScheduleItem.deleteMany({
            where: { contractId: furniture.id },
          });
        }
        await tx.installmentPlan.upsert({
          where: { contractId: furniture.id },
          create: {
            contractId: furniture.id,
            period: installmentPeriod!,
            financedAmount: installmentSum!,
            monthlyPayment: installmentMonthlyPayment!,
            firstPaymentDate: generateSchedule
              ? firstInstallmentDate(contractDate)
              : null,
          },
          update: {
            period: installmentPeriod!,
            financedAmount: installmentSum!,
            monthlyPayment: installmentMonthlyPayment!,
            firstPaymentDate: generateSchedule
              ? firstInstallmentDate(contractDate)
              : null,
          },
        });
        if (generateSchedule) {
          await tx.installmentScheduleItem.createMany({
            data: buildInstallmentSchedule(
              furniture.id,
              contractDate,
              installmentPeriod!,
              installmentSum!,
              installmentMonthlyPayment!,
            ),
          });
        }
      } else if (installmentTermsChanged) {
        if (
          existingFurniture?.payments.some(
            (payment) =>
              payment.purpose === 'Рассрочка' ||
              payment.installmentAllocations.length > 0,
          )
        ) {
          throw new ConflictException(
            'Installment schedule cannot be changed after an installment payment.',
          );
        }
        await tx.installmentPlan.deleteMany({
          where: { contractId: furniture.id },
        });
      }
    }
    const serviceTotal = deliveryCost.plus(assemblyCost);
    const existingServices = await tx.contract.findFirst({
      where: { orderId, kind: 'services' },
      include: {
        serviceLines: true,
        payments: { select: { amount: true } },
      },
    });
    if (
      existingServices &&
      serviceTotal.lessThan(existingServices.totalAmount)
    ) {
      assertTotalCoversPayments(serviceTotal, existingServices.payments);
    }
    const servicesChanged = existingServices
      ? (() => {
          const lineAmounts = new Map(
            existingServices.serviceLines.map((line) => [
              line.kind,
              line.lineTotal,
            ]),
          );
          return !(
            existingServices.number === serviceContractNumber &&
            existingServices.contractDate.getTime() ===
              contractDate.getTime() &&
            existingServices.totalAmount.equals(serviceTotal) &&
            existingServices.requiredPrepayment.isZero() &&
            jsonEquals(existingServices.customerSnapshot, snapshot) &&
            lineAmounts.size === 2 &&
            lineAmounts.get('delivery')?.equals(deliveryCost) &&
            lineAmounts.get('assembly')?.equals(assemblyCost)
          );
        })()
      : true;
    const services = await tx.contract.upsert({
      where: {
        orderId_kind_sequence: { orderId, kind: 'services', sequence: 1 },
      },
      create: {
        id: randomUUID(),
        orderId,
        kind: 'services',
        sequence: 1,
        number: serviceContractNumber,
        contractDate,
        totalAmount: serviceTotal,
        requiredPrepayment: 0,
        paymentScheme: 'regular',
        customerSnapshot: snapshot,
      },
      update: !servicesChanged
        ? {}
        : {
            number: serviceContractNumber,
            contractDate,
            totalAmount: serviceTotal,
            customerSnapshot: snapshot,
            issuedAt: null,
            mandatoryIssuedAt: null,
            version: { increment: 1 },
          },
      select: { id: true },
    });
    if (!servicesChanged) return;
    await tx.serviceContractLine.deleteMany({
      where: { contractId: services.id },
    });
    await tx.serviceContractLine.createMany({
      data: [
        {
          id: randomUUID(),
          contractId: services.id,
          kind: 'delivery',
          lineTotal: deliveryCost,
        },
        {
          id: randomUUID(),
          contractId: services.id,
          kind: 'assembly',
          lineTotal: assemblyCost,
        },
      ],
    });
  }

  private async save(
    input: CreateOrderDto | UpdateOrderDto,
    id?: string,
    createdById?: string,
  ) {
    const baseNumber = input.contractNumber.replace(/(?:\/Р|\/ЮР)+$/u, '');
    const mattresses = input.mattresses;
    if (!input.hasFurniture && input.hasInstallment) {
      throw new BadRequestException(
        'Installments require a furniture contract.',
      );
    }
    try {
      return await runSerializableTransaction(this.prisma, async (tx) => {
        const existing = id
          ? await tx.order.findUnique({
              where: { id },
              select: {
                version: true,
                customerId: true,
                showroomId: true,
                orderDate: true,
                deliveryDateFrom: true,
                deliveryDateTo: true,
                productionDays: true,
                liftingCost: true,
                address: true,
                contracts: {
                  where: { kind: { in: ['furniture', 'services'] } },
                  select: {
                    kind: true,
                    totalAmount: true,
                    requiredPrepayment: true,
                    paymentScheme: true,
                    installmentPlan: { select: { period: true } },
                  },
                },
              },
            })
          : null;
        if (id && !existing) throw new NotFoundException('Order not found.');
        if (
          id &&
          (!('version' in input) || existing!.version !== input.version)
        ) {
          throw new ConflictException(
            'Order has changed. Reload before editing.',
          );
        }
        const customerId =
          input.customerId !== undefined
            ? input.customerId
            : existing?.customerId;
        if (!customerId) {
          throw new BadRequestException('Invalid customer assignment.');
        }
        const customer = customerId
          ? await tx.customer.findUnique({
              where: { id: customerId },
              select: CUSTOMER_SELECT,
            })
          : null;
        if (customerId && !customer) {
          throw new BadRequestException('Invalid customer assignment.');
        }
        const customerChanged = customerId !== existing?.customerId;
        if (customer && (!id || customerChanged)) {
          const normalizedPhone = normalizePhone(customer.phoneNumber);
          const blacklistEntry = await tx.blacklistEntry.findFirst({
            where: {
              OR: [
                { customerId: customer.id },
                ...(normalizedPhone ? [{ phoneNumber: normalizedPhone }] : []),
              ],
            },
            select: { id: true },
          });
          if (blacklistEntry) {
            throw new ConflictException('Customer is blacklisted.');
          }
        }
        const showroomId =
          input.showroomId !== undefined
            ? input.showroomId
            : existing?.showroomId;
        if (!showroomId) {
          throw new BadRequestException('Invalid showroom assignment.');
        }
        const showroomChanged = showroomId !== existing?.showroomId;
        if (showroomId && (!id || showroomChanged)) {
          const showroom = await tx.showroom.findFirst({
            where: { id: showroomId, isActive: true },
            select: { id: true },
          });
          if (!showroom) {
            throw new BadRequestException('Invalid showroom assignment.');
          }
        }
        const isLegalEntity = customer?.type === 'legalEntity';
        if (isLegalEntity && input.hasInstallment) {
          throw new BadRequestException(
            'Installments are not available for legal entities.',
          );
        }
        if (isLegalEntity && (mattresses?.length ?? 0) > 0) {
          throw new BadRequestException(
            'Mattress contracts are not available for legal entities.',
          );
        }
        const contractNumber = isLegalEntity
          ? `${baseNumber}/ЮР`
          : baseNumber + (input.hasInstallment ? '/Р' : '');
        const serviceContractNumber = `${baseNumber}${
          isLegalEntity ? '/ЮР' : ''
        }/У`;
        if (
          !baseNumber ||
          Array.from(contractNumber).length > 255 ||
          Array.from(serviceContractNumber).length > 255
        ) {
          throw new BadRequestException('Invalid final contract number.');
        }
        const productCost = new Prisma.Decimal(
          input.hasFurniture ? input.productCost! : 0,
        );
        const prepayment = new Prisma.Decimal(
          input.hasFurniture ? input.prepayment! : 0,
        );
        const deliveryCost = new Prisma.Decimal(input.deliveryCost);
        const assemblyCost = new Prisma.Decimal(input.assemblyCost);
        const existingFurniture = existing?.contracts.find(
          (contract) => contract.kind === 'furniture',
        );
        const liftingCost = new Prisma.Decimal(
          input.liftingCost ?? existing?.liftingCost ?? 0,
        );
        if (prepayment.greaterThan(productCost)) {
          throw new BadRequestException(
            'Prepayment cannot exceed product cost.',
          );
        }
        if (
          isLegalEntity &&
          input.hasFurniture &&
          !prepayment.equals(productCost.times('0.5')) &&
          !prepayment.equals(productCost)
        ) {
          throw new BadRequestException(
            'Legal-entity furniture prepayment must be 50% or 100%.',
          );
        }
        if (!input.hasInstallment && input.installmentPeriod != null) {
          throw new BadRequestException(
            'Installment period is only allowed for installment orders.',
          );
        }
        const installmentPeriod = input.hasInstallment
          ? input.installmentPeriod
          : null;
        if (
          input.hasInstallment &&
          (installmentPeriod == null ||
            installmentPeriod < 2 ||
            installmentPeriod > 8)
        ) {
          throw new BadRequestException(
            'Installment period must be between 2 and 8 months.',
          );
        }
        const installmentSum = input.hasInstallment
          ? productCost.minus(prepayment)
          : null;
        const installmentMonthlyPayment =
          installmentSum && installmentPeriod
            ? installmentSum
                .dividedBy(installmentPeriod)
                .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP)
            : null;
        const paymentTermsChanged =
          !existingFurniture ||
          !prepayment.equals(existingFurniture.requiredPrepayment) ||
          !productCost.equals(existingFurniture.totalAmount) ||
          (input.hasInstallment ? 'installment' : 'regular') !==
            existingFurniture.paymentScheme ||
          installmentPeriod !==
            (existingFurniture.installmentPlan?.period ?? null);
        if (input.hasFurniture && paymentTermsChanged && !isLegalEntity) {
          const settings = await tx.factorySettings.findUnique({
            where: { id: 1 },
            select: {
              prepaymentPercent: true,
              installmentPrepaymentPercent: true,
              installmentMaxValue: true,
            },
          });
          const percent = input.hasInstallment
            ? settings?.installmentPrepaymentPercent
            : settings?.prepaymentPercent;
          if (percent) {
            const minimum = productCost
              .times(percent)
              .dividedBy(100)
              .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
            if (prepayment.lessThan(minimum)) {
              throw new BadRequestException(
                'Prepayment is below the configured minimum.',
              );
            }
          }
          if (
            installmentSum &&
            settings &&
            settings.installmentMaxValue.greaterThan(0) &&
            installmentSum.greaterThan(settings.installmentMaxValue)
          ) {
            throw new BadRequestException(
              'Installment sum exceeds the configured maximum.',
            );
          }
        }
        const orderDate = input.orderDate
          ? new Date(`${input.orderDate}T00:00:00.000Z`)
          : (existing?.orderDate ?? currentMoscowDate());
        const deliveryDateFrom = input.deliveryDateFrom
          ? new Date(`${input.deliveryDateFrom}T00:00:00.000Z`)
          : existing?.deliveryDateFrom;
        const deliveryDateTo = input.deliveryDateTo
          ? new Date(`${input.deliveryDateTo}T00:00:00.000Z`)
          : existing?.deliveryDateTo;
        if (
          !deliveryDateFrom ||
          !deliveryDateTo ||
          deliveryDateTo < deliveryDateFrom
        ) {
          throw new BadRequestException(
            'Укажите корректный диапазон даты доставки: «До» не раньше «От».',
          );
        }
        const productionDays =
          input.productionDays ?? existing?.productionDays ?? 25;
        const address =
          input.address !== undefined
            ? input.address?.trim() || null
            : (existing?.address ?? null);
        const data = {
          productType: input.productType,
          liftingCost,
          ...(input.comment !== undefined
            ? { comment: input.comment?.trim() || null }
            : {}),
          ...(input.address !== undefined ? { address } : {}),
          ...(input.floor !== undefined ? { floor: input.floor } : {}),
          ...(input.elevator !== undefined ? { elevator: input.elevator } : {}),
          customerId,
          showroomId,
          orderDate,
          deliveryDateFrom,
          deliveryDateTo,
          productionDays,
        };
        let orderId = id;
        if (id && 'version' in input) {
          const updated = await tx.order.updateMany({
            where: { id, version: input.version },
            data: { ...data, version: { increment: 1 } },
          });
          if (updated.count !== 1)
            throw new ConflictException(
              'Order has changed. Reload before editing.',
            );
        } else {
          if (!createdById) {
            throw new Error('Order creator is required.');
          }
          orderId = randomUUID();
          await tx.order.create({
            data: {
              ...data,
              id: orderId,
              createdById: BigInt(createdById),
            },
          });
        }
        const snapshot = customerSnapshot(customer, address);
        await this.syncCoreContracts(
          tx,
          orderId!,
          contractNumber,
          serviceContractNumber,
          orderDate,
          snapshot,
          input.hasFurniture,
          productCost,
          prepayment,
          input.hasInstallment,
          installmentPeriod ?? null,
          installmentSum,
          installmentMonthlyPayment,
          deliveryCost,
          assemblyCost,
          existing ? productionDays !== existing.productionDays : true,
        );
        if (!isLegalEntity) {
          await this.syncMattresses(
            tx,
            orderId!,
            baseNumber,
            orderDate,
            snapshot,
            mattresses,
          );
        }
        const order = await tx.order.findUniqueOrThrow({
          where: { id: orderId },
          include: ORDER_INCLUDE,
        });
        return publicOrder(order);
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'An order or contract with this number already exists.',
        );
      }
      if (
        id &&
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2034'
      )
        throw new ConflictException(
          'Order has changed. Reload before editing.',
        );
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        ['P2003', 'P2034'].includes(error.code)
      ) {
        throw new BadRequestException(
          'Customer or showroom assignment changed. Please try again.',
        );
      }
      throw error;
    }
  }
}
