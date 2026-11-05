import { Prisma } from '../../generated/prisma/client';
import type { CompanyCompositionDto } from './company-composition.dto';
import type { CompanyStatisticsScopeDto } from './company-statistics.dto';
import { analyticsMoney } from './company-overview.presenter';
const Decimal = Prisma.Decimal.clone({ precision: 40 });
export type CompositionRow = Omit<
  CompanyCompositionDto,
  'scope' | 'generatedAt' | 'methodologyVersion'
>;
export function presentCompanyComposition(
  row: CompositionRow,
  scope: CompanyStatisticsScopeDto,
  now: Date,
): CompanyCompositionDto {
  return {
    ...row,
    scope,
    generatedAt: now.toISOString(),
    methodologyVersion: 'company-v1',
    summary: {
      ...row.summary,
      salesAmount: analyticsMoney(row.summary.salesAmount),
    },
    comparisonSummary: row.comparisonSummary
      ? {
          ...row.comparisonSummary,
          salesAmount: analyticsMoney(row.comparisonSummary.salesAmount),
        }
      : null,
    mix: row.mix.map((r) => ({ ...r, amount: analyticsMoney(r.amount) })),
    services: row.services.map((r) => ({
      ...r,
      amount: analyticsMoney(r.amount),
    })),
    serviceCoverage: {
      ...row.serviceCoverage,
      contractAmount: analyticsMoney(row.serviceCoverage.contractAmount),
      lineAmount: analyticsMoney(row.serviceCoverage.lineAmount),
      differenceAmount: analyticsMoney(row.serviceCoverage.differenceAmount),
    },
    mattressSeries: row.mattressSeries.map((r) => ({
      ...r,
      amount: analyticsMoney(r.amount),
      averageUnitAmount:
        r.quantity === null || r.quantity === 0
          ? null
          : new Decimal(r.amount)
              .dividedBy(r.quantity)
              .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP)
              .toFixed(2),
    })),
  };
}
