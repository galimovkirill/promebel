import { Prisma } from '../../generated/prisma/client';
import type {
  CompanyCashSummaryDto,
  CompanyPaymentsDto,
} from './company-payments.dto';
import type { CompanyStatisticsScopeDto } from './company-statistics.dto';
import { analyticsMoney } from './company-overview.presenter';

const Decimal = Prisma.Decimal.clone({ precision: 40 });
export type PaymentsRow = Omit<
  CompanyPaymentsDto,
  'scope' | 'generatedAt' | 'methodologyVersion'
>;
export function presentCash(
  row: Omit<CompanyCashSummaryDto, 'netReceiptsAmount'>,
): CompanyCashSummaryDto {
  return {
    ...row,
    receiptsAmount: analyticsMoney(row.receiptsAmount),
    refundsAmount: analyticsMoney(row.refundsAmount),
    netReceiptsAmount: new Decimal(row.receiptsAmount)
      .minus(row.refundsAmount)
      .toFixed(2),
  };
}
function dates(from: string, to: string) {
  const start = Date.parse(`${from}T00:00:00Z`),
    end = Date.parse(`${to}T00:00:00Z`);
  return Array.from({ length: (end - start) / 86400000 + 1 }, (_, i) =>
    new Date(start + i * 86400000).toISOString().slice(0, 10),
  );
}
export function presentCompanyPayments(
  row: PaymentsRow,
  scope: CompanyStatisticsScopeDto,
  now: Date,
): CompanyPaymentsDto {
  const daily = (
    rows: PaymentsRow['daily'],
    period: CompanyStatisticsScopeDto['comparisonPeriod'],
  ) => {
    const byDate = new Map(rows.map((r) => [r.date, r]));
    return period
      ? dates(period.dateFrom, period.dateTo).map((date) => ({
          date,
          ...presentCash(
            byDate.get(date) ?? {
              paymentCount: 0,
              receiptsAmount: '0',
              refundsAmount: '0',
            },
          ),
        }))
      : [];
  };
  const start = Date.parse(`${row.exposure.asOfDate}T00:00:00Z`);
  const end = new Date(start + 29 * 86400000).toISOString().slice(0, 10);
  const upcoming = new Map(row.upcomingDaily.map((r) => [r.date, r]));
  return {
    ...row,
    scope,
    generatedAt: now.toISOString(),
    methodologyVersion: 'company-v1',
    summary: presentCash(row.summary),
    comparisonSummary: row.comparisonSummary
      ? presentCash(row.comparisonSummary)
      : null,
    daily: daily(row.daily, scope.period),
    comparisonDaily: daily(row.comparisonDaily, scope.comparisonPeriod),
    exposure: {
      ...row.exposure,
      balanceAmount: analyticsMoney(row.exposure.balanceAmount),
      overdueAmount: analyticsMoney(row.exposure.overdueAmount),
      upcomingAmount: analyticsMoney(row.exposure.upcomingAmount),
      dueTodayAmount: analyticsMoney(row.exposure.dueTodayAmount),
    },
    aging: row.aging.map((r) => ({ ...r, amount: analyticsMoney(r.amount) })),
    upcomingDaily: dates(row.exposure.asOfDate, end).map((date) => ({
      date,
      orderCount: upcoming.get(date)?.orderCount ?? 0,
      amount: analyticsMoney(upcoming.get(date)?.amount ?? '0'),
    })),
  };
}
