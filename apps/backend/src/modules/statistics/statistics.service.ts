import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import type { StatisticsQueryDto } from './statistics.dto';
import { USER_NAME_SELECT, userDisplayName } from '../../common/user-name';
import { contractBaseNumber } from '../../common/contract-number';

const ZERO = new Prisma.Decimal(0);
const MOSCOW_OFFSET = '+03:00';

type Bucket = 'day' | 'week' | 'month';
type OrderRow = Awaited<ReturnType<StatisticsService['loadOrders']>>[number];

function parseDate(value: string) {
  return new Date(`${value}T00:00:00.000Z`);
}

function formatDate(value: Date) {
  return value.toISOString().slice(0, 10);
}

function addDays(value: Date, days: number) {
  const next = new Date(value);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

function decimal(value: Prisma.Decimal | string | number = 0) {
  return new Prisma.Decimal(value);
}

function money(value: Prisma.Decimal) {
  return value.toDecimalPlaces(2).toFixed(2);
}

function percent(value: Prisma.Decimal) {
  return value.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP).toFixed(2);
}

function paymentAmount(payments: OrderRow['contracts'][number]['payments']) {
  return payments.reduce(
    (total, payment) =>
      payment.direction === 'receipt'
        ? total.plus(payment.amount)
        : total.minus(payment.amount),
    ZERO,
  );
}

function customerLabel(customer: OrderRow['customer']) {
  if (!customer) return 'Клиент не указан';
  if (customer.type === 'legalEntity') return customer.legalName ?? 'Юр. лицо';
  const name = [customer.lastName, customer.firstName, customer.middleName]
    .filter(Boolean)
    .join(' ');
  return name || 'Физ. лицо';
}

@Injectable()
export class StatisticsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  private orderWhere(
    query: StatisticsQueryDto,
    dateFrom?: string,
    dateTo?: string,
  ): Prisma.OrderWhereInput {
    return {
      ...(dateFrom && dateTo
        ? {
            orderDate: {
              gte: parseDate(dateFrom),
              lte: parseDate(dateTo),
            },
          }
        : {}),
      ...(query.showroomId ? { showroomId: query.showroomId } : {}),
      ...(query.createdById ? { createdById: BigInt(query.createdById) } : {}),
      ...(query.customerType
        ? { customer: { is: { type: query.customerType } } }
        : {}),
      ...(query.paymentScheme === 'installment'
        ? {
            contracts: {
              some: { kind: 'furniture', paymentScheme: 'installment' },
            },
          }
        : query.paymentScheme === 'regular'
          ? { contracts: { none: { paymentScheme: 'installment' } } }
          : {}),
    };
  }

  async loadOrders(
    query: StatisticsQueryDto,
    dateFrom?: string,
    dateTo?: string,
  ) {
    return this.prisma.order.findMany({
      where: this.orderWhere(query, dateFrom, dateTo),
      select: {
        id: true,
        orderDate: true,
        showroom: { select: { id: true, code: true, name: true } },
        createdBy: { select: { id: true, ...USER_NAME_SELECT } },
        customer: {
          select: {
            type: true,
            firstName: true,
            lastName: true,
            middleName: true,
            legalName: true,
          },
        },
        contracts: {
          select: {
            kind: true,
            number: true,
            totalAmount: true,
            paymentScheme: true,
            payments: { select: { amount: true, direction: true } },
          },
        },
      },
      orderBy: [{ orderDate: 'asc' }, { id: 'asc' }],
    });
  }

  private summarizeOrders(orders: OrderRow[]) {
    const totalAmount = orders.reduce(
      (sum, order) =>
        sum.plus(
          order.contracts.reduce(
            (contractSum, contract) => contractSum.plus(contract.totalAmount),
            ZERO,
          ),
        ),
      ZERO,
    );
    const paidAmount = orders.reduce(
      (sum, order) =>
        sum.plus(
          order.contracts.reduce(
            (contractSum, contract) =>
              contractSum.plus(paymentAmount(contract.payments)),
            ZERO,
          ),
        ),
      ZERO,
    );
    const installmentCount = orders.filter((order) =>
      order.contracts.some(
        (contract) => contract.paymentScheme === 'installment',
      ),
    ).length;
    return {
      count: orders.length,
      totalAmount,
      paidAmount,
      balance: totalAmount.minus(paidAmount),
      averageAmount: orders.length
        ? totalAmount.dividedBy(orders.length)
        : ZERO,
      installmentShare: orders.length
        ? decimal(installmentCount).times(100).dividedBy(orders.length)
        : ZERO,
    };
  }

  private async loadPayments(
    query: StatisticsQueryDto,
    dateFrom?: string,
    dateTo?: string,
  ) {
    return this.prisma.contractPayment.findMany({
      where: {
        ...(dateFrom && dateTo
          ? {
              receivedAt: {
                gte: new Date(`${dateFrom}T00:00:00${MOSCOW_OFFSET}`),
                lt: new Date(
                  `${formatDate(addDays(parseDate(dateTo), 1))}T00:00:00${MOSCOW_OFFSET}`,
                ),
              },
            }
          : {}),
        contract: { order: this.orderWhere(query) },
      },
      select: {
        amount: true,
        direction: true,
        receivedAt: true,
        method: true,
        purpose: true,
        recordedBy: { select: { id: true, ...USER_NAME_SELECT } },
        reverses: {
          select: {
            method: true,
            purpose: true,
            recordedBy: { select: { id: true, ...USER_NAME_SELECT } },
          },
        },
      },
      orderBy: [{ receivedAt: 'asc' }, { id: 'asc' }],
    });
  }

  private summarizePayments(
    payments: Awaited<ReturnType<StatisticsService['loadPayments']>>,
  ) {
    let receipts = ZERO;
    let refunds = ZERO;
    const method = new Map<string, { label: string; amount: Prisma.Decimal }>();
    const purpose = new Map<
      string,
      { label: string; amount: Prisma.Decimal }
    >();
    const recipient = new Map<
      string,
      { label: string; amount: Prisma.Decimal }
    >();
    const add = (
      map: Map<string, { label: string; amount: Prisma.Decimal }>,
      key: string,
      label: string,
      amount: Prisma.Decimal,
    ) => {
      const current = map.get(key)?.amount ?? ZERO;
      map.set(key, { label, amount: current.plus(amount) });
    };
    for (const payment of payments) {
      const attributedPayment = payment.reverses ?? payment;
      const signed =
        payment.direction === 'receipt'
          ? payment.amount
          : payment.amount.negated();
      if (payment.direction === 'receipt')
        receipts = receipts.plus(payment.amount);
      else refunds = refunds.plus(payment.amount);
      add(
        method,
        attributedPayment.method ?? 'unknown',
        attributedPayment.method ?? 'Не указан',
        signed,
      );
      add(
        purpose,
        attributedPayment.purpose ?? 'unknown',
        attributedPayment.purpose ?? 'Не указано',
        signed,
      );
      add(
        recipient,
        attributedPayment.recordedBy.id.toString(),
        userDisplayName(attributedPayment.recordedBy),
        signed,
      );
    }
    const groups = (
      values: Map<string, { label: string; amount: Prisma.Decimal }>,
    ) =>
      [...values.entries()]
        .map(([key, value]) => ({
          key,
          label: value.label,
          amount: money(value.amount),
        }))
        .sort((left, right) => Number(right.amount) - Number(left.amount));
    return {
      receipts,
      refunds,
      netReceipts: receipts.minus(refunds),
      byMethod: groups(method),
      byPurpose: groups(purpose),
      byRecipient: groups(recipient),
    };
  }

  private breakdown(
    orders: OrderRow[],
    totalAmount: Prisma.Decimal,
    selector: (order: OrderRow) => { key: string; label: string },
  ) {
    const groups = new Map<string, { label: string; orders: OrderRow[] }>();
    for (const order of orders) {
      const selected = selector(order);
      const group = groups.get(selected.key) ?? {
        label: selected.label,
        orders: [],
      };
      group.orders.push(order);
      groups.set(selected.key, group);
    }
    return [...groups.entries()]
      .map(([key, group]) => {
        const summary = this.summarizeOrders(group.orders);
        return {
          key,
          label: group.label,
          orderCount: summary.count,
          totalAmount: money(summary.totalAmount),
          paidAmount: money(summary.paidAmount),
          balance: money(summary.balance),
          averageAmount: money(summary.averageAmount),
          share: percent(
            totalAmount.isZero()
              ? ZERO
              : summary.totalAmount.times(100).dividedBy(totalAmount),
          ),
        };
      })
      .sort(
        (left, right) => Number(right.totalAmount) - Number(left.totalAmount),
      );
  }

  private change(current: Prisma.Decimal, previous: Prisma.Decimal) {
    if (previous.isZero()) return null;
    return percent(current.minus(previous).times(100).dividedBy(previous));
  }

  async get(query: StatisticsQueryDto, creatorScopeId?: string) {
    if (Boolean(query.dateFrom) !== Boolean(query.dateTo))
      throw new BadRequestException(
        'Statistics period must include both dates.',
      );
    const hasPeriod = Boolean(query.dateFrom && query.dateTo);
    const selectedFirst = hasPeriod ? parseDate(query.dateFrom!) : null;
    const selectedLast = hasPeriod ? parseDate(query.dateTo!) : null;
    const selectedDayCount =
      selectedFirst && selectedLast
        ? Math.round(
            (selectedLast.getTime() - selectedFirst.getTime()) / 86_400_000,
          ) + 1
        : null;
    if (selectedDayCount !== null && selectedDayCount < 1)
      throw new BadRequestException('Invalid statistics period.');

    const previousTo = selectedFirst ? addDays(selectedFirst, -1) : null;
    const previousFrom =
      previousTo && selectedDayCount
        ? addDays(previousTo, -(selectedDayCount - 1))
        : null;
    const [
      orders,
      previousOrders,
      payments,
      previousPayments,
      showrooms,
      creators,
    ] = await Promise.all([
      this.loadOrders(query, query.dateFrom, query.dateTo),
      previousFrom && previousTo
        ? this.loadOrders(
            query,
            formatDate(previousFrom),
            formatDate(previousTo),
          )
        : Promise.resolve([]),
      this.loadPayments(query, query.dateFrom, query.dateTo),
      previousFrom && previousTo
        ? this.loadPayments(
            query,
            formatDate(previousFrom),
            formatDate(previousTo),
          )
        : Promise.resolve([]),
      this.prisma.showroom.findMany({
        select: { id: true, code: true, name: true },
        orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
      }),
      this.prisma.user.findMany({
        ...(creatorScopeId ? { where: { id: BigInt(creatorScopeId) } } : {}),
        select: { id: true, ...USER_NAME_SELECT },
        orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }, { id: 'asc' }],
      }),
    ]);
    const summary = this.summarizeOrders(orders);
    const previousSummary = this.summarizeOrders(previousOrders);
    const cashFlow = this.summarizePayments(payments);
    const previousCashFlow = this.summarizePayments(previousPayments);
    const allDates = [
      ...orders.map((order) => order.orderDate),
      ...payments.map(
        (payment) =>
          new Date(payment.receivedAt.getTime() + 3 * 60 * 60 * 1000),
      ),
    ];
    const fallbackDate = new Date();
    const first =
      selectedFirst ??
      (allDates.length
        ? new Date(
            allDates.reduce(
              (earliest, date) => Math.min(earliest, date.getTime()),
              Number.POSITIVE_INFINITY,
            ),
          )
        : fallbackDate);
    const last =
      selectedLast ??
      (allDates.length
        ? new Date(
            allDates.reduce(
              (latest, date) => Math.max(latest, date.getTime()),
              Number.NEGATIVE_INFINITY,
            ),
          )
        : fallbackDate);
    const dayCount =
      Math.round((last.getTime() - first.getTime()) / 86_400_000) + 1;
    const bucket: Bucket =
      dayCount <= 31 ? 'day' : dayCount <= 180 ? 'week' : 'month';

    const bucketKey = (date: Date) => {
      const value = new Date(date);
      if (bucket === 'day') return formatDate(value);
      if (bucket === 'week') {
        const offset = Math.floor(
          (value.getTime() - first.getTime()) / 86_400_000 / 7,
        );
        return formatDate(addDays(first, offset * 7));
      }
      return `${value.getUTCFullYear()}-${String(value.getUTCMonth() + 1).padStart(2, '0')}-01`;
    };
    const trend = new Map<
      string,
      { orderAmount: Prisma.Decimal; netReceipts: Prisma.Decimal }
    >();
    for (let cursor = first; cursor <= last; cursor = addDays(cursor, 1)) {
      const key = bucketKey(cursor);
      if (!trend.has(key))
        trend.set(key, { orderAmount: ZERO, netReceipts: ZERO });
    }
    for (const order of orders) {
      const key = bucketKey(order.orderDate);
      const row = trend.get(key)!;
      row.orderAmount = row.orderAmount.plus(
        order.contracts.reduce(
          (sum, contract) => sum.plus(contract.totalAmount),
          ZERO,
        ),
      );
    }
    for (const payment of payments) {
      const moscowDate = new Date(
        payment.receivedAt.getTime() + 3 * 60 * 60 * 1000,
      );
      const key = bucketKey(moscowDate);
      const row = trend.get(key)!;
      row.netReceipts = row.netReceipts.plus(
        payment.direction === 'receipt'
          ? payment.amount
          : payment.amount.negated(),
      );
    }

    const balances = orders
      .map((order) => {
        const item = this.summarizeOrders([order]);
        return {
          id: order.id,
          number: contractBaseNumber(order.contracts),
          customer: customerLabel(order.customer),
          showroom: order.showroom
            ? `${order.showroom.name} (${order.showroom.code})`
            : 'Без салона',
          orderDate: formatDate(order.orderDate),
          totalAmount: money(item.totalAmount),
          paidAmount: money(item.paidAmount),
          balance: money(item.balance),
        };
      })
      .filter((order) => decimal(order.balance).greaterThan(0))
      .sort((left, right) => Number(right.balance) - Number(left.balance))
      .slice(0, 10);

    return {
      period: {
        dateFrom: query.dateFrom ?? null,
        dateTo: query.dateTo ?? null,
        previousDateFrom: previousFrom ? formatDate(previousFrom) : null,
        previousDateTo: previousTo ? formatDate(previousTo) : null,
        bucket,
      },
      orders: {
        count: summary.count,
        totalAmount: money(summary.totalAmount),
        paidAmount: money(summary.paidAmount),
        balance: money(summary.balance),
        averageAmount: money(summary.averageAmount),
        installmentShare: percent(summary.installmentShare),
      },
      comparison: {
        orderCountPercent: hasPeriod
          ? this.change(decimal(summary.count), decimal(previousSummary.count))
          : null,
        totalAmountPercent: hasPeriod
          ? this.change(summary.totalAmount, previousSummary.totalAmount)
          : null,
        averageAmountPercent: hasPeriod
          ? this.change(summary.averageAmount, previousSummary.averageAmount)
          : null,
        netReceiptsPercent: hasPeriod
          ? this.change(cashFlow.netReceipts, previousCashFlow.netReceipts)
          : null,
      },
      cashFlow: {
        receipts: money(cashFlow.receipts),
        refunds: money(cashFlow.refunds),
        netReceipts: money(cashFlow.netReceipts),
        byMethod: cashFlow.byMethod,
        byPurpose: cashFlow.byPurpose,
        byRecipient: cashFlow.byRecipient,
      },
      trend: [...trend.entries()].map(([date, value]) => ({
        date,
        orderAmount: money(value.orderAmount),
        netReceipts: money(value.netReceipts),
      })),
      byShowroom: this.breakdown(orders, summary.totalAmount, (order) => ({
        key: order.showroom?.id ?? 'none',
        label: order.showroom
          ? `${order.showroom.name} (${order.showroom.code})`
          : 'Без салона',
      })),
      byCreator: this.breakdown(orders, summary.totalAmount, (order) => ({
        key: order.createdBy.id.toString(),
        label: userDisplayName(order.createdBy),
      })),
      largestBalances: balances,
      filters: {
        showrooms: showrooms.map((showroom) => ({
          id: showroom.id,
          label: `${showroom.name} (${showroom.code})`,
        })),
        creators: creators.map((creator) => ({
          id: creator.id.toString(),
          label: userDisplayName(creator),
        })),
      },
    };
  }
}
