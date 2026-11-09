import { currentMonthPeriod } from './company-payments.period';
import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import type { MyStatisticsQueryDto } from './statistics.dto';
import type { CompanyStatisticsQueryDto } from './company-statistics.dto';
import { companyStatisticsScope } from './company-statistics.scope';
import type { OptionsRow } from './company-statistics.query';
import type {
  CompanyDetailRowDto,
  CompanyDetailsQueryDto,
  CompanyDetailsDto,
} from './company-overview.dto';
import {
  companyDetailsQuery,
  companyOverviewQuery,
} from './company-overview.query';
import {
  analyticsMoney,
  presentCompanyOverview,
} from './company-overview.presenter';
import type { OverviewRow } from './company-overview.presenter';

import { companyTeamQuery } from './company-team.query';
import { presentCompanyTeam } from './company-team.presenter';
import type { TeamRow } from './company-team.presenter';

import {
  companyPaymentsQuery,
  companyPaymentDetailsQuery,
} from './company-payments.query';
import { presentCompanyPayments } from './company-payments.presenter';
import type { PaymentsRow } from './company-payments.presenter';
import type {
  CompanyPaymentDetailsQueryDto,
  CompanyPaymentRowDto,
} from './company-payments.dto';

import {
  companyCompositionQuery,
  companyBuyersQuery,
} from './company-composition.query';
import { presentCompanyComposition } from './company-composition.presenter';
import type { CompositionRow } from './company-composition.presenter';
import type {
  CompanyBuyersQueryDto,
  CompanyBuyerRowDto,
} from './company-composition.dto';
import { analyticsOrderMetrics } from './company-overview.presenter';

import type {
  CompanyTeamExportQueryDto,
  CompanyCompositionExportQueryDto,
} from './company-export.dto';
import {
  COMPANY_EXPORT_MAX_ROWS,
  detailsCsv,
  paymentDetailsCsv,
  buyersCsv,
  teamCsv,
  compositionCsv,
} from './company-export';

type StatisticsRow = {
  date: string;
  orderCount: number;
  salesAmount: Prisma.Decimal;
  productAmount: Prisma.Decimal;
  serviceAmount: Prisma.Decimal;
};

const DAY_MS = 24 * 60 * 60 * 1000;

function datePartsInMoscow(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Moscow',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? '';
  return {
    date: `${part('year')}-${part('month')}-${part('day')}`,
    monthStart: `${part('year')}-${part('month')}-01`,
  };
}

function utcDate(value: string) {
  return new Date(`${value}T00:00:00.000Z`);
}

function dateRange(input: MyStatisticsQueryDto) {
  if (Boolean(input.dateFrom) !== Boolean(input.dateTo))
    throw new BadRequestException(
      'Specify both the start and the end of the statistics period.',
    );
  const defaults = datePartsInMoscow();
  const dateFrom = input.dateFrom ?? defaults.monthStart;
  const dateTo = input.dateTo ?? defaults.date;
  const from = utcDate(dateFrom);
  const to = utcDate(dateTo);
  const days = Math.floor((to.getTime() - from.getTime()) / DAY_MS) + 1;
  if (days < 1)
    throw new BadRequestException(
      'Statistics period start cannot be later than its end.',
    );
  if (days > 366)
    throw new BadRequestException(
      'Statistics period cannot be longer than 366 days.',
    );
  return { dateFrom, dateTo, from, days };
}

@Injectable()
export class StatisticsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  private async resolveCompanyScope(
    input: CompanyStatisticsQueryDto,
    now = new Date(),
  ) {
    const scope = companyStatisticsScope(input, now);
    if (!input.allTime) return scope;
    const [row] = await this.prisma.$queryRaw<
      { dateFrom: string }[]
    >(Prisma.sql`
      SELECT LEAST(${scope.period.dateTo}::date,
        (SELECT min(order_date) FROM orders),
        (SELECT min((received_at AT TIME ZONE 'Europe/Moscow')::date) FROM contract_payments)
      )::text AS "dateFrom"
    `);
    return companyStatisticsScope(input, now, row.dateFrom);
  }

  private validateCompanySelections(
    scope: ReturnType<typeof companyStatisticsScope>,
    row: Pick<OptionsRow, 'options'>,
  ) {
    if (
      scope.creatorIds.some(
        (id) => !row.options.creators.some((option) => option.id === id),
      ) ||
      scope.showroomIds.some(
        (id) =>
          id !== 'unassigned' &&
          !row.options.showrooms.some((option) => option.id === id),
      )
    ) {
      throw new BadRequestException(
        'Выбранный салон или создатель недоступен. Сбросьте фильтры.',
      );
    }
  }

  // The public DTO caps pageSize at 100. Internal exports use a bounded single
  // statement, overriding pagination so a CSV never combines different pages.
  async exportCompanyDetails(input: CompanyDetailsQueryDto) {
    return detailsCsv(
      await this.companyDetails({
        ...input,
        page: 1,
        pageSize: COMPANY_EXPORT_MAX_ROWS + 1,
      }),
      input,
    );
  }
  async exportCompanyPaymentDetails(input: CompanyPaymentDetailsQueryDto) {
    return paymentDetailsCsv(
      await this.companyPaymentDetails({
        ...input,
        page: 1,
        pageSize: COMPANY_EXPORT_MAX_ROWS + 1,
      }),
      input,
    );
  }
  async exportCompanyBuyers(input: CompanyBuyersQueryDto) {
    return buyersCsv(
      await this.companyBuyers({
        ...input,
        page: 1,
        pageSize: COMPANY_EXPORT_MAX_ROWS + 1,
      }),
      input,
    );
  }
  async exportCompanyTeam(input: CompanyTeamExportQueryDto) {
    if (input.table !== 'creators' && input.sort === 'showroomCount')
      throw new BadRequestException(
        'Сортировка по числу салонов доступна только для сотрудников.',
      );
    return teamCsv(await this.companyTeam(input), input);
  }
  async exportCompanyComposition(input: CompanyCompositionExportQueryDto) {
    return compositionCsv(await this.companyComposition(input), input);
  }

  async companyComposition(input: CompanyStatisticsQueryDto) {
    const now = new Date(),
      scope = await this.resolveCompanyScope(input, now);
    const [row] = await this.prisma.$queryRaw<CompositionRow[]>(
      companyCompositionQuery(scope),
    );
    this.validateCompanySelections(scope, row);
    return presentCompanyComposition(row, scope);
  }
  async companyBuyers(input: CompanyBuyersQueryDto) {
    const scope = await this.resolveCompanyScope(input);
    const [row] = await this.prisma.$queryRaw<
      {
        options: OptionsRow['options'];
        data: CompanyBuyerRowDto[];
        total: number;
        totalAmount: string;
      }[]
    >(companyBuyersQuery(scope, input));
    this.validateCompanySelections(scope, row);
    return {
      scope,
      data: row.data.map((r) => ({ ...r, ...analyticsOrderMetrics(r) })),
      total: row.total,
      totalAmount: analyticsMoney(row.totalAmount),
      page: input.page ?? 1,
      pageSize: input.pageSize ?? 25,
    };
  }

  async companyPayments(input: CompanyStatisticsQueryDto) {
    const now = new Date();
    const scope = await this.resolveCompanyScope(input, now);
    const today = companyStatisticsScope({}, now).period.dateTo;
    const [row] = await this.prisma.$queryRaw<PaymentsRow[]>(
      companyPaymentsQuery(scope, today),
    );
    this.validateCompanySelections(scope, row);
    return presentCompanyPayments(row, scope);
  }

  async companyPaymentDetails(input: CompanyPaymentDetailsQueryDto) {
    const now = new Date();
    const scope = await this.resolveCompanyScope(input, now);
    const asOfDate = companyStatisticsScope({}, now).period.dateTo;
    const view = input.view ?? 'ledger';
    if (
      (input.bucket && view !== 'overdue') ||
      (input.dueDate && view !== 'currentMonth')
    ) {
      throw new BadRequestException(
        'Проверьте фильтры выбранного списка платежей.',
      );
    }
    const [row] = await this.prisma.$queryRaw<
      {
        selectionValid: boolean;
        data: CompanyPaymentRowDto[];
        total: number;
        totalAmount: string;
      }[]
    >(companyPaymentDetailsQuery(scope, input, asOfDate));
    if (!row.selectionValid)
      throw new BadRequestException(
        'Выбранный салон или создатель недоступен. Сбросьте фильтры.',
      );
    return {
      scope,
      asOfDate,
      ...(view === 'currentMonth'
        ? { currentMonthPeriod: currentMonthPeriod(asOfDate) }
        : {}),
      view,
      page: input.page ?? 1,
      pageSize: input.pageSize ?? 25,
      total: row.total,
      totalAmount: analyticsMoney(row.totalAmount),
      data: row.data.map((r) => ({
        ...r,
        amount: analyticsMoney(r.amount),
        scheduledAmount:
          r.scheduledAmount === null ? null : analyticsMoney(r.scheduledAmount),
        paidAmount: r.paidAmount === null ? null : analyticsMoney(r.paidAmount),
      })),
    };
  }

  async companyTeam(input: CompanyStatisticsQueryDto) {
    const now = new Date();
    const scope = await this.resolveCompanyScope(input, now);
    const [row] = await this.prisma.$queryRaw<TeamRow[]>(
      companyTeamQuery(scope),
    );
    this.validateCompanySelections(scope, row);
    return presentCompanyTeam(row, scope);
  }

  async companyOverview(input: CompanyStatisticsQueryDto) {
    const now = new Date();
    const scope = await this.resolveCompanyScope(input, now);
    const [row] = await this.prisma.$queryRaw<OverviewRow[]>(
      companyOverviewQuery(scope),
    );
    this.validateCompanySelections(scope, row);
    return presentCompanyOverview(row, scope);
  }

  async companyDetails(
    input: CompanyDetailsQueryDto,
  ): Promise<CompanyDetailsDto> {
    const now = new Date();
    const scope = await this.resolveCompanyScope(input, now);
    const asOfDate = companyStatisticsScope({}, now).period.dateTo;
    const view = input.view ?? 'orders';
    if (
      (input.productType &&
        (view !== 'orders' || input.kind !== 'furniture')) ||
      (input.customerId && view !== 'orders') ||
      (input.serviceKind && (view !== 'orders' || input.kind !== 'services')) ||
      ((input.mattressSeries || input.mattressDetails) &&
        (view !== 'orders' || input.kind !== 'mattress')) ||
      (input.mattressSeries && input.mattressDetails)
    ) {
      throw new BadRequestException('Проверьте фильтры состава заказов.');
    }
    if (input.kind && view !== 'orders')
      throw new BadRequestException(
        'Вид договора доступен только для списка заказов.',
      );
    const [row] = await this.prisma.$queryRaw<
      {
        selectionValid: boolean;
        data: CompanyDetailRowDto[];
        total: number;
        totalAmount: string;
      }[]
    >(companyDetailsQuery(scope, input));
    if (!row.selectionValid)
      throw new BadRequestException(
        'Выбранный салон или создатель недоступен. Сбросьте фильтры.',
      );
    return {
      total: row.total,
      scope,
      asOfDate,
      view,
      basis:
        view === 'withoutSchedule'
          ? 'current'
          : view === 'payments'
            ? 'paymentDate'
            : 'orderDate',
      page: input.page ?? 1,
      pageSize: input.pageSize ?? 25,
      totalAmount: analyticsMoney(row.totalAmount),
      data: row.data.map((item) => ({
        ...item,
        amount: analyticsMoney(item.amount),
      })),
    };
  }

  async mine(input: MyStatisticsQueryDto, userId: string) {
    const { dateFrom, dateTo, from, days } = dateRange(input);
    const rows = await this.prisma.$queryRaw<StatisticsRow[]>(Prisma.sql`
      SELECT
        order_row.order_date::text AS date,
        COUNT(DISTINCT order_row.id)::int AS "orderCount",
        COALESCE(SUM(contract.total_amount), 0)::numeric AS "salesAmount",
        COALESCE(SUM(contract.total_amount) FILTER (
          WHERE contract.kind IN ('furniture', 'mattress')
        ), 0)::numeric AS "productAmount",
        COALESCE(SUM(contract.total_amount) FILTER (
          WHERE contract.kind = 'services'
        ), 0)::numeric AS "serviceAmount"
      FROM orders AS order_row
      LEFT JOIN contracts AS contract ON contract.order_id = order_row.id
      WHERE order_row.created_by_id = ${BigInt(userId)}
        AND order_row.order_date >= ${dateFrom}::date
        AND order_row.order_date <= ${dateTo}::date
      GROUP BY order_row.order_date
      ORDER BY order_row.order_date
    `);
    const byDate = new Map(rows.map((row) => [row.date, row]));
    const zero = new Prisma.Decimal(0);
    let orderCount = 0;
    let salesAmount = zero;
    let productAmount = zero;
    let serviceAmount = zero;
    for (const row of rows) {
      orderCount += row.orderCount;
      salesAmount = salesAmount.plus(row.salesAmount);
      productAmount = productAmount.plus(row.productAmount);
      serviceAmount = serviceAmount.plus(row.serviceAmount);
    }
    const daily = Array.from({ length: days }, (_, index) => {
      const date = new Date(from.getTime() + index * DAY_MS)
        .toISOString()
        .slice(0, 10);
      const row = byDate.get(date);
      return {
        date,
        orderCount: row?.orderCount ?? 0,
        salesAmount: row?.salesAmount.toFixed(2) ?? '0.00',
      };
    });
    return {
      period: { dateFrom, dateTo },
      summary: {
        orderCount,
        salesAmount: salesAmount.toFixed(2),
        averageOrderAmount:
          orderCount === 0
            ? '0.00'
            : salesAmount
                .dividedBy(orderCount)
                .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP)
                .toFixed(2),
        productAmount: productAmount.toFixed(2),
        serviceAmount: serviceAmount.toFixed(2),
      },
      daily,
    };
  }
}
