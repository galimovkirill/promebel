import { currentMonthPeriod } from './company-payments.period';
import type { CompanyPaymentsDto } from './company-payments.dto';
import type { CompanyStatisticsScopeDto } from './company-statistics.dto';
import { analyticsMoney } from './company-overview.presenter';

export type PaymentsRow = Omit<
  CompanyPaymentsDto,
  'scope' | 'currentMonthPeriod'
>;
export function presentCompanyPayments(
  row: PaymentsRow,
  scope: CompanyStatisticsScopeDto,
): CompanyPaymentsDto {
  const month = currentMonthPeriod(row.exposure.asOfDate);
  return {
    options: row.options,
    scope,
    exposure: {
      ...row.exposure,
      balanceAmount: analyticsMoney(row.exposure.balanceAmount),
      overdueAmount: analyticsMoney(row.exposure.overdueAmount),
      currentMonthAmount: analyticsMoney(row.exposure.currentMonthAmount),
    },
    currentMonthPeriod: month,
  };
}
