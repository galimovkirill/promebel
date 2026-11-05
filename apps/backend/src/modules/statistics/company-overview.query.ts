import { Prisma } from '../../generated/prisma/client';
import type { CompanyStatisticsScopeDto } from './company-statistics.dto';
import {
  companyFoundationQuery,
  companyOrderWhere,
} from './company-statistics.query';
import type { CompanyDetailsQueryDto } from './company-overview.dto';

export const signedPayment = Prisma.sql`CASE WHEN p.direction = 'refund' THEN -p.amount ELSE p.amount END`;

// Every monetary fact set is reduced to its own grain before being combined.
export function companyFacts(scope: CompanyStatisticsScopeDto) {
  return Prisma.sql`
    scoped_orders AS (
      SELECT o.id, o.order_date, o.showroom_id, o.customer_id, o.created_by_id
      FROM orders o ${companyOrderWhere(scope)}
    ), scoped_contracts AS (
      SELECT c.* FROM contracts c JOIN scoped_orders o ON o.id = c.order_id
    ), contract_paid AS (
      SELECT p.contract_id, sum(${signedPayment}) AS paid
      FROM contract_payments p JOIN scoped_contracts c ON c.id = p.contract_id GROUP BY p.contract_id
    ), contract_balances AS (
      SELECT c.*, c.total_amount - COALESCE(p.paid, 0) AS balance
      FROM scoped_contracts c LEFT JOIN contract_paid p ON p.contract_id = c.id
    ), schedule_paid AS (
      SELECT a.schedule_item_id, sum(CASE WHEN p.direction = 'refund' THEN -a.amount ELSE a.amount END) AS paid
      FROM installment_payment_allocations a JOIN contract_payments p ON p.id = a.payment_id
      JOIN scoped_contracts c ON c.id = p.contract_id GROUP BY a.schedule_item_id
    ), schedule_balances AS (
      SELECT s.id, s.contract_id, c.order_id, s.due_date, s.amount AS scheduled_amount, COALESCE(p.paid, 0) AS paid_amount, GREATEST(s.amount - COALESCE(p.paid, 0), 0) AS balance
      FROM installment_schedule_items s JOIN scoped_contracts c ON c.id = s.contract_id
      LEFT JOIN schedule_paid p ON p.schedule_item_id = s.id
    )
  `;
}

function orderPeriod(from: string | undefined, to: string | undefined) {
  return from && to
    ? Prisma.sql`order_date >= ${from}::date AND order_date <= ${to}::date`
    : Prisma.sql`false`;
}
export function paymentPeriod(
  from: string | undefined,
  to: string | undefined,
) {
  return from && to
    ? Prisma.sql`p.received_at >= (${from}::date::timestamp AT TIME ZONE 'Europe/Moscow') AND p.received_at < ((${to}::date + 1)::timestamp AT TIME ZONE 'Europe/Moscow')`
    : Prisma.sql`false`;
}
function summary(orders: Prisma.Sql, payments: Prisma.Sql) {
  return Prisma.sql`jsonb_build_object(
    'orderCount', (SELECT count(*)::int FROM order_values WHERE ${orders}),
    'salesAmount', (SELECT COALESCE(sum(amount), 0)::text FROM order_values WHERE ${orders}),
    'receiptsAmount', (SELECT COALESCE(sum(p.amount) FILTER (WHERE p.direction = 'receipt'), 0)::text FROM contract_payments p JOIN scoped_contracts c ON c.id = p.contract_id WHERE ${payments}),
    'refundsAmount', (SELECT COALESCE(sum(p.amount) FILTER (WHERE p.direction = 'refund'), 0)::text FROM contract_payments p JOIN scoped_contracts c ON c.id = p.contract_id WHERE ${payments})
  )`;
}
function daily(period: Prisma.Sql) {
  return Prisma.sql`COALESCE((SELECT jsonb_agg(jsonb_build_object('date', date, 'orderCount', count, 'salesAmount', amount) ORDER BY date)
    FROM (SELECT order_date::text AS date, count(*)::int AS count, sum(amount)::text AS amount FROM order_values WHERE ${period} GROUP BY order_date) d), '[]'::jsonb)`;
}

export function companyExposure(today: string) {
  return Prisma.sql`jsonb_build_object(
        'asOfDate', ${today}::text,
        'balanceAmount', (SELECT COALESCE(sum(balance), 0)::text FROM contract_balances WHERE balance > 0),
        'balanceOrderCount', (SELECT count(DISTINCT order_id)::int FROM contract_balances WHERE balance > 0),
        'overpaidContractCount', (SELECT count(*)::int FROM contract_balances WHERE balance < 0),
        'overdueAmount', (SELECT COALESCE(sum(balance), 0)::text FROM schedule_balances WHERE due_date < ${today}::date),
        'overdueOrderCount', (SELECT count(DISTINCT order_id)::int FROM schedule_balances WHERE due_date < ${today}::date AND balance > 0),
        'upcomingAmount', (SELECT COALESCE(sum(balance), 0)::text FROM schedule_balances WHERE due_date >= ${today}::date AND due_date < ${today}::date + 30),
        'upcomingOrderCount', (SELECT count(DISTINCT order_id)::int FROM schedule_balances WHERE due_date >= ${today}::date AND due_date < ${today}::date + 30 AND balance > 0),
        'installmentPlanCount', (SELECT count(*)::int FROM installment_plans p JOIN scoped_contracts c ON c.id = p.contract_id),
        'withoutSchedule', (SELECT count(*)::int FROM installment_plans p JOIN scoped_contracts c ON c.id = p.contract_id WHERE NOT EXISTS (SELECT 1 FROM installment_schedule_items s WHERE s.contract_id = p.contract_id))
      )`;
}

export function companyOverviewQuery(
  scope: CompanyStatisticsScopeDto,
  today: string,
) {
  const current = orderPeriod(scope.period.dateFrom, scope.period.dateTo);
  const previous = orderPeriod(
    scope.comparisonPeriod?.dateFrom,
    scope.comparisonPeriod?.dateTo,
  );
  return Prisma.sql`
    WITH foundation AS (${companyFoundationQuery(scope)}), ${companyFacts(scope)},
    order_values AS (
      SELECT o.*, COALESCE(sum(c.total_amount), 0) AS amount,
        COALESCE(sum(c.total_amount) FILTER (WHERE c.kind = 'furniture'), 0) AS furniture,
        COALESCE(sum(c.total_amount) FILTER (WHERE c.kind = 'mattress'), 0) AS mattress,
        COALESCE(sum(c.total_amount) FILTER (WHERE c.kind = 'services'), 0) AS services
      FROM scoped_orders o LEFT JOIN scoped_contracts c ON c.order_id = o.id
      GROUP BY o.id, o.order_date, o.showroom_id, o.customer_id, o.created_by_id
    )
    SELECT foundation.*,
      ${summary(current, paymentPeriod(scope.period.dateFrom, scope.period.dateTo))} AS summary,
      ${scope.comparisonPeriod ? summary(previous, paymentPeriod(scope.comparisonPeriod.dateFrom, scope.comparisonPeriod.dateTo)) : Prisma.sql`NULL::jsonb`} AS "comparisonSummary",
      ${daily(current)} AS daily, ${daily(previous)} AS "comparisonDaily",
      COALESCE((SELECT jsonb_agg(jsonb_build_object('id', id, 'name', name, 'isActive', active, 'orderCount', count, 'salesAmount', amount::text) ORDER BY amount DESC, name, id)
        FROM (SELECT s.id::text AS id, COALESCE(s.name, 'Без салона') AS name, COALESCE(s.is_active, false) AS active,
          count(*)::int AS count, sum(v.amount) AS amount
          FROM order_values v LEFT JOIN showrooms s ON s.id = v.showroom_id WHERE ${current}
          GROUP BY s.id, s.name, s.is_active) ranked), '[]'::jsonb) AS showrooms,
      (SELECT jsonb_build_object('furniture', COALESCE(sum(furniture), 0)::text, 'mattress', COALESCE(sum(mattress), 0)::text, 'services', COALESCE(sum(services), 0)::text) FROM order_values WHERE ${current}) AS mix,
      ${companyExposure(today)} AS exposure
    FROM foundation
  `;
}

export function companyDetailsQuery(
  scope: CompanyStatisticsScopeDto,
  input: CompanyDetailsQueryDto,
  today: string,
) {
  const view = input.view ?? 'orders';
  let facts: Prisma.Sql;
  if (view === 'payments') {
    facts = Prisma.sql`SELECT p.id::text, c.order_id, c.number, (p.received_at AT TIME ZONE 'Europe/Moscow')::date AS date, ${signedPayment} AS amount, p.direction::text AS direction
      FROM contract_payments p JOIN scoped_contracts c ON c.id = p.contract_id WHERE ${paymentPeriod(scope.period.dateFrom, scope.period.dateTo)}`;
  } else if (view === 'balance') {
    facts = Prisma.sql`SELECT c.id::text, c.order_id, c.number, c.contract_date AS date, c.balance AS amount, NULL::text AS direction FROM contract_balances c WHERE c.balance > 0`;
  } else if (view === 'overdue' || view === 'upcoming') {
    const due =
      view === 'overdue'
        ? Prisma.sql`s.due_date < ${today}::date`
        : Prisma.sql`s.due_date >= ${today}::date AND s.due_date < ${today}::date + 30`;
    facts = Prisma.sql`SELECT s.id::text, c.order_id, c.number, s.due_date AS date, s.balance AS amount, NULL::text AS direction FROM schedule_balances s JOIN scoped_contracts c ON c.id = s.contract_id WHERE s.balance > 0 AND ${due}`;
  } else {
    const extra =
      view === 'withoutShowroom'
        ? Prisma.sql`AND o.showroom_id IS NULL`
        : view === 'withoutCustomer'
          ? Prisma.sql`AND o.customer_id IS NULL`
          : view === 'withoutSchedule'
            ? Prisma.sql`AND EXISTS (SELECT 1 FROM installment_plans p JOIN scoped_contracts c ON c.id = p.contract_id WHERE c.order_id = o.id AND NOT EXISTS (SELECT 1 FROM installment_schedule_items s WHERE s.contract_id = p.contract_id))`
            : Prisma.empty;
    const kind = input.kind
      ? Prisma.sql`AND c.kind = ${input.kind}::contract_kind`
      : Prisma.empty;
    const amount = input.serviceKind
      ? Prisma.sql`COALESCE(sum((SELECT COALESCE(sum(l.line_total),0) FROM service_contract_lines l WHERE l.contract_id=c.id AND l.kind=${input.serviceKind}::service_kind)),0)`
      : Prisma.sql`COALESCE(sum(c.total_amount),0)`;
    const serviceFilter = input.serviceKind
      ? Prisma.sql`AND EXISTS(SELECT 1 FROM scoped_contracts sc JOIN service_contract_lines l ON l.contract_id=sc.id WHERE sc.order_id=o.id AND l.kind=${input.serviceKind}::service_kind AND l.line_total>0)`
      : Prisma.empty;
    const mattressFilter =
      input.mattressSeries || input.mattressDetails
        ? Prisma.sql`AND c.id IN (SELECT mc.id FROM scoped_contracts mc LEFT JOIN mattress_contract_details d ON d.contract_id=mc.id WHERE ${input.mattressDetails ? Prisma.sql`NULLIF(btrim(d.series),'') IS NULL` : Prisma.sql`btrim(d.series)=${input.mattressSeries}`})`
        : Prisma.empty;
    facts = Prisma.sql`SELECT o.id::text, o.id AS order_id,
      COALESCE((SELECT c.number FROM scoped_contracts c WHERE c.order_id = o.id AND c.kind = 'services' LIMIT 1), o.id::text) AS number,
      o.order_date AS date, ${amount} AS amount, NULL::text AS direction
      FROM scoped_orders o LEFT JOIN scoped_contracts c ON c.order_id = o.id ${kind}
      WHERE ${view === 'withoutSchedule' ? Prisma.sql`true` : orderPeriod(scope.period.dateFrom, scope.period.dateTo)} ${extra}
      ${input.kind ? Prisma.sql`AND c.id IS NOT NULL` : Prisma.empty} ${input.customerId ? Prisma.sql`AND o.customer_id=${input.customerId}::uuid` : Prisma.empty} ${serviceFilter} ${mattressFilter}
      GROUP BY o.id, o.order_date`;
  }
  const page = input.page ?? 1;
  const pageSize = input.pageSize ?? 25;
  const showroomIds = scope.showroomIds.filter((id) => id !== 'unassigned');
  const validShowrooms = showroomIds.length
    ? Prisma.sql`(SELECT count(*) FROM showrooms WHERE id IN (${Prisma.join(showroomIds.map((id) => Prisma.sql`${id}::uuid`))})) = ${showroomIds.length}`
    : Prisma.sql`true`;
  const validCreators = scope.creatorIds.length
    ? Prisma.sql`(SELECT count(*) FROM users WHERE id IN (${Prisma.join(scope.creatorIds.map((id) => BigInt(id)))})) = ${scope.creatorIds.length}`
    : Prisma.sql`true`;
  return Prisma.sql`
    WITH ${companyFacts(scope)}, facts AS (${facts})
    SELECT (${validShowrooms} AND ${validCreators}) AS "selectionValid", (SELECT count(*)::int FROM facts) AS total,
      (SELECT COALESCE(sum(amount), 0)::text FROM facts) AS "totalAmount",
      COALESCE((SELECT jsonb_agg(detail_row ORDER BY detail_row.date DESC, detail_row.id DESC) FROM (
        SELECT f.id, f.order_id::text AS "orderId", f.number, f.date::text, s.name AS "showroomName",
          concat_ws(' ', u.last_name, u.first_name, u.middle_name) AS "creatorName", f.amount::text, f.direction
        FROM facts f JOIN scoped_orders o ON o.id = f.order_id
        LEFT JOIN showrooms s ON s.id = o.showroom_id JOIN users u ON u.id = o.created_by_id
        ORDER BY f.date DESC, f.id DESC LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}
      ) detail_row), '[]'::jsonb) AS data
  `;
}
