import { analyticsDaily } from './company-team-daily.presenter';
import type { CompanyTeamDto } from './company-team.dto';
import type { CompanyStatisticsScopeDto } from './company-statistics.dto';
import { analyticsOrderMetrics } from './company-overview.presenter';

export type TeamRow = Omit<CompanyTeamDto, 'scope'>;
export function presentCompanyTeam(
  row: TeamRow,
  scope: CompanyStatisticsScopeDto,
): CompanyTeamDto {
  return {
    options: row.options,
    scope,
    summary: analyticsOrderMetrics(row.summary),
    comparisonSummary: row.comparisonSummary
      ? analyticsOrderMetrics(row.comparisonSummary)
      : null,
    daily: analyticsDaily(row.daily, scope.period),
    comparisonDaily: analyticsDaily(
      row.comparisonDaily,
      scope.comparisonPeriod,
    ),
    showrooms: row.showrooms.map((s) => ({
      ...s,
      metrics: analyticsOrderMetrics(s.metrics),
      comparison: s.comparison ? analyticsOrderMetrics(s.comparison) : null,
    })),
    creators: row.creators.map((u) => ({
      ...u,
      metrics: analyticsOrderMetrics(u.metrics),
      comparison: u.comparison ? analyticsOrderMetrics(u.comparison) : null,
    })),
  };
}
