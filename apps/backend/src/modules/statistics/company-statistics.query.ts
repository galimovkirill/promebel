import { Prisma } from '../../generated/prisma/client';
import type {
  AnalyticsCoverageDto,
  AnalyticsFilterOptionsDto,
  CompanyStatisticsScopeDto,
} from './company-statistics.dto';

export type FoundationRow = {
  coverage: AnalyticsCoverageDto;
  options: AnalyticsFilterOptionsDto;
};

// One statement gives options and independent aggregates a single read snapshot.
export function companyOrderWhere(scope: CompanyStatisticsScopeDto) {
  const filters: Prisma.Sql[] = [];
  const assigned = scope.showroomIds.filter((id) => id !== 'unassigned');
  if (scope.showroomIds.length) {
    const parts: Prisma.Sql[] = [];
    if (assigned.length)
      parts.push(
        Prisma.sql`o.showroom_id IN (${Prisma.join(assigned.map((id) => Prisma.sql`${id}::uuid`))})`,
      );
    if (scope.showroomIds.includes('unassigned'))
      parts.push(Prisma.sql`o.showroom_id IS NULL`);
    filters.push(Prisma.sql`(${Prisma.join(parts, ' OR ')})`);
  }
  if (scope.creatorIds.length)
    filters.push(
      Prisma.sql`o.created_by_id IN (${Prisma.join(scope.creatorIds.map((id) => BigInt(id)))})`,
    );
  return filters.length
    ? Prisma.sql`WHERE ${Prisma.join(filters, ' AND ')}`
    : Prisma.empty;
}

export function companyFoundationQuery(scope: CompanyStatisticsScopeDto) {
  const where = companyOrderWhere(scope);
  const { dateFrom, dateTo } = scope.period;
  return Prisma.sql`
    WITH scoped_orders AS (
      SELECT o.id, o.order_date, o.showroom_id, o.customer_id FROM orders o ${where}
    ), period_orders AS (
      SELECT * FROM scoped_orders WHERE order_date >= ${dateFrom}::date AND order_date <= ${dateTo}::date
    ), period_contracts AS (
      SELECT c.* FROM contracts c JOIN period_orders o ON o.id = c.order_id
    ), period_payments AS (
      SELECT p.method FROM contract_payments p
      JOIN contracts c ON c.id = p.contract_id JOIN scoped_orders o ON o.id = c.order_id
      WHERE p.received_at >= (${dateFrom}::date::timestamp AT TIME ZONE 'Europe/Moscow')
        AND p.received_at < ((${dateTo}::date + 1)::timestamp AT TIME ZONE 'Europe/Moscow')
    )
    SELECT jsonb_build_object(
      'firstOrderDate', (SELECT min(order_date)::text FROM scoped_orders),
      'lastOrderDate', (SELECT max(order_date)::text FROM scoped_orders),
      'orderCount', (SELECT count(*)::int FROM period_orders),
      'withoutShowroom', (SELECT count(*)::int FROM period_orders WHERE showroom_id IS NULL),
      'withoutCustomer', (SELECT count(*)::int FROM period_orders WHERE customer_id IS NULL),
      'installmentPlanCount', (SELECT count(*)::int FROM installment_plans p JOIN period_contracts c ON c.id = p.contract_id),
      'withoutSchedule', (SELECT count(*)::int FROM installment_plans p JOIN period_contracts c ON c.id = p.contract_id WHERE NOT EXISTS (SELECT 1 FROM installment_schedule_items s WHERE s.contract_id = p.contract_id)),
      'serviceMismatchCount', (SELECT count(*)::int FROM period_contracts c WHERE c.kind = 'services' AND c.total_amount <> COALESCE((SELECT sum(l.line_total) FROM service_contract_lines l WHERE l.contract_id = c.id), 0)),
      'mattressMissingDetailsCount', (SELECT count(*)::int FROM period_contracts c WHERE c.kind = 'mattress' AND NOT EXISTS (SELECT 1 FROM mattress_contract_details d WHERE d.contract_id = c.id)),
      'zeroValueContractCount', (SELECT count(*)::int FROM period_contracts WHERE total_amount = 0),
      'paymentCount', (SELECT count(*)::int FROM period_payments),
      'withoutPaymentMethod', (SELECT count(*)::int FROM period_payments WHERE method IS NULL OR btrim(method) = '')
    ) AS coverage,
    jsonb_build_object(
      'showrooms', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', id::text, 'code', code, 'name', name, 'isActive', is_active) ORDER BY is_active DESC, name, id) FROM showrooms), '[]'::jsonb),
      'creators', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', id::text, 'name', concat_ws(' ', last_name, first_name, middle_name), 'role', role) ORDER BY last_name, first_name, id) FROM users), '[]'::jsonb)
    ) AS options
  `;
}
