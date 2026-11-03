import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import type { MyStatisticsQueryDto } from './statistics.dto';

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
