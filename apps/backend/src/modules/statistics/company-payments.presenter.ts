import { currentMonthPeriod } from './company-payments.period';
import type {
  CompanyCashSummaryDto,
  CompanyPaymentsDto,
} from './company-payments.dto';
import type { CompanyStatisticsScopeDto } from './company-statistics.dto';
import { analyticsMoney } from './company-overview.presenter';

export type PaymentsRow = Omit<
  CompanyPaymentsDto,
  'scope' | 'currentMonthPeriod'
>;
export function presentCash(row: CompanyCashSummaryDto): CompanyCashSummaryDto {
  return {
    ...row,
    receiptsAmount: analyticsMoney(row.receiptsAmount),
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
            },
          ),
        }))
      : [];
  };
  const month = currentMonthPeriod(row.exposure.asOfDate);
  const currentMonth = new Map(row.currentMonthDaily.map((r) => [r.date, r]));
  return {
    options: row.options,
    scope,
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
      currentMonthAmount: analyticsMoney(row.exposure.currentMonthAmount),
    },
    aging: row.aging.map((r) => ({ ...r, amount: analyticsMoney(r.amount) })),
    currentMonthPeriod: month,
    currentMonthDaily: dates(month.dateFrom, month.dateTo).map((date) => ({
      date,
      orderCount: currentMonth.get(date)?.orderCount ?? 0,
      amount: analyticsMoney(currentMonth.get(date)?.amount ?? '0'),
    })),
  };
}
