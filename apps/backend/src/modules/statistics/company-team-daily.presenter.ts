import type { CompanyDailyDto } from './company-team.dto';
import type { CompanyStatisticsScopeDto } from './company-statistics.dto';
import { analyticsMoney } from './company-overview.presenter';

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
