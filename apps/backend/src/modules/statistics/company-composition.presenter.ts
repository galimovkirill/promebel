import { Prisma } from '../../generated/prisma/client';
import type { CompanyCompositionDto } from './company-composition.dto';
import type { CompanyStatisticsScopeDto } from './company-statistics.dto';
import { analyticsMoney } from './company-overview.presenter';
const Decimal = Prisma.Decimal.clone({ precision: 40 });
export type CompositionRow = Omit<CompanyCompositionDto, 'scope'>;
export function presentCompanyComposition(
  row: CompositionRow,
  scope: CompanyStatisticsScopeDto,
): CompanyCompositionDto {
  return {
    options: row.options,
    scope,
    summary: row.summary,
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
