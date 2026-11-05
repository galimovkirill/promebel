import { Prisma } from '../../generated/prisma/client';
import type { CompanyStatisticsScopeDto } from './company-statistics.dto';
import {
  companyFoundationQuery,
  companyOrderWhere,
} from './company-statistics.query';

// Order values are reduced before any showroom/creator grouping. No payment joins.
export function companyTeamQuery(scope: CompanyStatisticsScopeDto) {
  const period = (p: CompanyStatisticsScopeDto['comparisonPeriod']) =>
    p
      ? Prisma.sql`v.order_date BETWEEN ${p.dateFrom}::date AND ${p.dateTo}::date`
      : Prisma.sql`false`;
  const current = period(scope.period);
  const previous = period(scope.comparisonPeriod);
  const metrics = (condition: Prisma.Sql) => Prisma.sql`jsonb_build_object(
    'orderCount', count(v.id) FILTER (WHERE ${condition})::int,
    'salesAmount', COALESCE(sum(v.amount) FILTER (WHERE ${condition}), 0)::text)`;
  const comparison = scope.comparisonPeriod
    ? metrics(previous)
    : Prisma.sql`NULL::jsonb`;
  const showroomIds = scope.showroomIds.filter((id) => id !== 'unassigned');
  const showroomFilter = !scope.showroomIds.length
    ? Prisma.empty
    : showroomIds.length
      ? Prisma.sql`WHERE s.id IN (${Prisma.join(showroomIds.map((id) => Prisma.sql`${id}::uuid`))})`
      : Prisma.sql`WHERE false`;
  const creatorFilter = scope.creatorIds.length
    ? Prisma.sql`WHERE u.id IN (${Prisma.join(scope.creatorIds.map((id) => BigInt(id)))})`
    : Prisma.empty;
  const daily = (
    condition: Prisma.Sql,
  ) => Prisma.sql`COALESCE((SELECT jsonb_agg(jsonb_build_object(
    'date', date, 'orderCount', count, 'salesAmount', amount) ORDER BY date)
    FROM (SELECT v.order_date::text AS date, count(*)::int AS count, sum(v.amount)::text AS amount
      FROM order_values v WHERE ${condition} GROUP BY v.order_date) d), '[]'::jsonb)`;
  return Prisma.sql`
    WITH foundation AS (${companyFoundationQuery(scope)}),
    order_values AS (
      SELECT o.id, o.order_date, o.showroom_id, o.created_by_id, COALESCE(sum(c.total_amount), 0) AS amount
      FROM orders o LEFT JOIN contracts c ON c.order_id = o.id ${companyOrderWhere(scope)}
      GROUP BY o.id, o.order_date, o.showroom_id, o.created_by_id
    ), showroom_candidates AS (
      SELECT s.id, s.name, s.is_active FROM showrooms s ${showroomFilter}
      UNION ALL SELECT NULL::uuid, 'Без салона', false
      WHERE EXISTS (SELECT 1 FROM order_values v WHERE v.showroom_id IS NULL AND (${current} OR ${previous}))
    ), showroom_metrics AS (
      SELECT s.id::text, s.name, s.is_active AS "isActive", ${metrics(current)} AS metrics, ${comparison} AS comparison
      FROM showroom_candidates s LEFT JOIN order_values v ON v.showroom_id IS NOT DISTINCT FROM s.id
      GROUP BY s.id, s.name, s.is_active
    ), creator_metrics AS (
      SELECT u.id::text, concat_ws(' ', u.last_name, u.first_name, u.middle_name) AS name, u.role,
        count(DISTINCT v.showroom_id) FILTER (WHERE ${current})::int AS "showroomCount",
        ${metrics(current)} AS metrics, ${comparison} AS comparison
      FROM users u LEFT JOIN order_values v ON v.created_by_id = u.id ${creatorFilter}
      GROUP BY u.id, u.last_name, u.first_name, u.middle_name, u.role
    )
    SELECT foundation.*,
      (SELECT ${metrics(current)} FROM order_values v) AS summary,
      ${scope.comparisonPeriod ? Prisma.sql`(SELECT ${metrics(previous)} FROM order_values v)` : Prisma.sql`NULL::jsonb`} AS "comparisonSummary",
      COALESCE((SELECT jsonb_agg(to_jsonb(s) ORDER BY (s.metrics->>'salesAmount')::numeric DESC, s.name, s.id) FROM showroom_metrics s), '[]'::jsonb) AS showrooms,
      COALESCE((SELECT jsonb_agg(to_jsonb(u) ORDER BY (u.metrics->>'salesAmount')::numeric DESC, u.name, u.id) FROM creator_metrics u), '[]'::jsonb) AS creators,
      ${daily(current)} AS daily, ${daily(previous)} AS "comparisonDaily"
    FROM foundation
  `;
}
