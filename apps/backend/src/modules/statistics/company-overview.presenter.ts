import { Prisma } from '../../generated/prisma/client';
import type { OptionsRow } from './company-statistics.query';
import type { CompanyMixDto, CompanySummaryDto } from './company-overview.dto';
import type { CompanyStatisticsScopeDto } from './company-statistics.dto';

const AnalyticsDecimal = Prisma.Decimal.clone({ precision: 40 });

type RawSummary = Pick<
  CompanySummaryDto,
  'orderCount' | 'salesAmount' | 'receiptsAmount'
>;
export type OverviewRow = OptionsRow & {
  summary: RawSummary;
  comparisonSummary: RawSummary | null;
  mix: CompanyMixDto;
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
    averageOrderAmount: analyticsOrderMetrics(row).averageOrderAmount,
  };
}
export function presentCompanyOverview(
  row: OverviewRow,
  scope: CompanyStatisticsScopeDto,
) {
  return {
    options: row.options,
    scope,
    summary: summary(row.summary),
    comparisonSummary: row.comparisonSummary
      ? summary(row.comparisonSummary)
      : null,
    mix: {
      furniture: analyticsMoney(row.mix.furniture),
      cabinetFurniture: analyticsMoney(row.mix.cabinetFurniture),
      bed: analyticsMoney(row.mix.bed),
      mattress: analyticsMoney(row.mix.mattress),
      services: analyticsMoney(row.mix.services),
    },
  };
}
