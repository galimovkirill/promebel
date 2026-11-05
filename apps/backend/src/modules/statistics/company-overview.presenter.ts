import { Prisma } from '../../generated/prisma/client';
import type { FoundationRow } from './company-statistics.query';
import type {
  CompanyDailyDto,
  CompanyExposureDto,
  CompanyMixDto,
  CompanyShowroomDto,
  CompanySummaryDto,
} from './company-overview.dto';
import type { CompanyStatisticsScopeDto } from './company-statistics.dto';

const AnalyticsDecimal = Prisma.Decimal.clone({ precision: 40 });

type RawSummary = Pick<
  CompanySummaryDto,
  'orderCount' | 'salesAmount' | 'receiptsAmount' | 'refundsAmount'
>;
export type OverviewRow = FoundationRow & {
  summary: RawSummary;
  comparisonSummary: RawSummary | null;
  daily: CompanyDailyDto[];
  comparisonDaily: CompanyDailyDto[];
  showrooms: CompanyShowroomDto[];
  mix: CompanyMixDto;
  exposure: CompanyExposureDto;
};
export const analyticsMoney = (value: string) =>
  new AnalyticsDecimal(value).toFixed(2);
export function analyticsOrderMetrics(row: {
  orderCount: number;
  salesAmount: string;
}) {
  return {
    orderCount: row.orderCount,
    salesAmount: analyticsMoney(row.salesAmount),
    averageOrderAmount:
      row.orderCount === 0
        ? null
        : new AnalyticsDecimal(row.salesAmount)
            .dividedBy(row.orderCount)
            .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP)
            .toFixed(2),
  };
}
function summary(row: RawSummary): CompanySummaryDto {
  return {
    ...row,
    salesAmount: analyticsMoney(row.salesAmount),
    receiptsAmount: analyticsMoney(row.receiptsAmount),
    refundsAmount: analyticsMoney(row.refundsAmount),
    averageOrderAmount: analyticsOrderMetrics(row).averageOrderAmount,
    netReceiptsAmount: new AnalyticsDecimal(row.receiptsAmount)
      .minus(row.refundsAmount)
      .toFixed(2),
  };
}
export function analyticsDaily(
  rows: CompanyDailyDto[],
  period: CompanyStatisticsScopeDto['comparisonPeriod'],
) {
  if (!period) return [];
  const byDate = new Map(rows.map((row) => [row.date, row]));
  const start = Date.parse(`${period.dateFrom}T00:00:00Z`);
  const days =
    (Date.parse(`${period.dateTo}T00:00:00Z`) - start) / 86400000 + 1;
  return Array.from({ length: days }, (_, i) => {
    const date = new Date(start + i * 86400000).toISOString().slice(0, 10);
    const row = byDate.get(date);
    return {
      date,
      orderCount: row?.orderCount ?? 0,
      salesAmount: analyticsMoney(row?.salesAmount ?? '0'),
    };
  });
}
export function presentCompanyOverview(
  row: OverviewRow,
  scope: CompanyStatisticsScopeDto,
  now: Date,
) {
  return {
    ...row,
    scope,
    generatedAt: now.toISOString(),
    methodologyVersion: 'company-v1',
    summary: summary(row.summary),
    comparisonSummary: row.comparisonSummary
      ? summary(row.comparisonSummary)
      : null,
    daily: analyticsDaily(row.daily, scope.period),
    comparisonDaily: analyticsDaily(
      row.comparisonDaily,
      scope.comparisonPeriod,
    ),
    showrooms: row.showrooms.map((item) => ({
      ...item,
      salesAmount: analyticsMoney(item.salesAmount),
    })),
    mix: {
      furniture: analyticsMoney(row.mix.furniture),
      mattress: analyticsMoney(row.mix.mattress),
      services: analyticsMoney(row.mix.services),
    },
    exposure: {
      ...row.exposure,
      balanceAmount: analyticsMoney(row.exposure.balanceAmount),
      overdueAmount: analyticsMoney(row.exposure.overdueAmount),
      upcomingAmount: analyticsMoney(row.exposure.upcomingAmount),
    },
  };
}
