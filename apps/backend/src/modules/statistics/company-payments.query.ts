import { Prisma } from '../../generated/prisma/client';
import type { CompanyStatisticsScopeDto } from './company-statistics.dto';
import { companyOptionsQuery } from './company-statistics.query';
import { companyFacts, paymentPeriod } from './company-overview.query';
import type {
  AgingBucket,
  CompanyPaymentDetailsQueryDto,
} from './company-payments.dto';

function companyPaymentFacts(scope: CompanyStatisticsScopeDto) {
  return Prisma.sql`${companyFacts(scope)}, contract_paid AS (
    SELECT p.contract_id, sum(p.amount) AS paid
    FROM contract_payments p JOIN scoped_contracts c ON c.id = p.contract_id GROUP BY p.contract_id
  ), contract_balances AS (
    SELECT c.*, c.total_amount - COALESCE(p.paid, 0) AS balance
    FROM scoped_contracts c LEFT JOIN contract_paid p ON p.contract_id = c.id
  ), schedule_paid AS (
      SELECT a.schedule_item_id, sum(a.amount) AS paid
      FROM installment_payment_allocations a JOIN contract_payments p ON p.id = a.payment_id
      JOIN scoped_contracts c ON c.id = p.contract_id GROUP BY a.schedule_item_id
    ), schedule_balances AS (
      SELECT s.id, s.contract_id, c.order_id, s.due_date, s.amount AS scheduled_amount, COALESCE(p.paid, 0) AS paid_amount, GREATEST(s.amount - COALESCE(p.paid, 0), 0) AS balance
      FROM installment_schedule_items s JOIN scoped_contracts c ON c.id = s.contract_id
      LEFT JOIN schedule_paid p ON p.schedule_item_id = s.id
  )`;
}

function companyPaymentExposure(today: string) {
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

export function agingCondition(today: string, bucket: AgingBucket) {
  const [min, max] = {
    '1-7': [1, 7],
    '8-30': [8, 30],
    '31-60': [31, 60],
    '61+': [61, null],
  }[bucket];
  return max === null
    ? Prisma.sql`${today}::date - s.due_date >= ${min}`
    : Prisma.sql`${today}::date - s.due_date BETWEEN ${min} AND ${max}`;
}
export function companyPaymentsQuery(
  scope: CompanyStatisticsScopeDto,
  today: string,
) {
  const current = paymentPeriod(scope.period.dateFrom, scope.period.dateTo);
  const previous = paymentPeriod(
    scope.comparisonPeriod?.dateFrom,
    scope.comparisonPeriod?.dateTo,
  );
  const summary = (where: Prisma.Sql) => Prisma.sql`(SELECT jsonb_build_object(
    'paymentCount',count(*)::int,
    'receiptsAmount', COALESCE(sum(p.amount),0)::text)
    FROM scoped_payments p WHERE ${where})`;
  const daily = (
    where: Prisma.Sql,
  ) => Prisma.sql`COALESCE((SELECT jsonb_agg(jsonb_build_object(
    'date',date,'paymentCount',count,'receiptsAmount',receipts) ORDER BY date)
    FROM (SELECT (p.received_at AT TIME ZONE 'Europe/Moscow')::date::text AS date, count(*)::int AS count,
      COALESCE(sum(p.amount),0)::text AS receipts
      FROM scoped_payments p WHERE ${where} GROUP BY (p.received_at AT TIME ZONE 'Europe/Moscow')::date) d),'[]'::jsonb)`;
  return Prisma.sql`
    WITH foundation AS (${companyOptionsQuery()}), ${companyPaymentFacts(scope)},
    scoped_payments AS (SELECT p.* FROM contract_payments p JOIN scoped_contracts c ON c.id=p.contract_id),
    aging_groups(bucket,first_day,last_day) AS (VALUES ('1-7',1,7),('8-30',8,30),('31-60',31,60),('61+',61,NULL::int))
    SELECT foundation.*,
      ${summary(current)} AS summary,
      ${scope.comparisonPeriod ? summary(previous) : Prisma.sql`NULL::jsonb`} AS "comparisonSummary",
      ${daily(current)} AS daily, ${daily(previous)} AS "comparisonDaily",
      (${companyPaymentExposure(today)} || jsonb_build_object(
        'dueTodayAmount',(SELECT COALESCE(sum(balance),0)::text FROM schedule_balances WHERE due_date=${today}::date),
        'dueTodayOrderCount',(SELECT count(DISTINCT order_id)::int FROM schedule_balances WHERE due_date=${today}::date AND balance>0)
      )) AS exposure,
      (SELECT jsonb_agg(jsonb_build_object('bucket',bucket,'amount',amount,'orderCount',orders,'itemCount',items) ORDER BY first_day)
        FROM (SELECT b.bucket,b.first_day,COALESCE(sum(s.balance),0)::text AS amount,count(DISTINCT s.order_id)::int AS orders,count(s.id)::int AS items
          FROM aging_groups b LEFT JOIN schedule_balances s ON s.balance>0 AND ${today}::date-s.due_date>=b.first_day AND (b.last_day IS NULL OR ${today}::date-s.due_date<=b.last_day)
          GROUP BY b.bucket,b.first_day) a) AS aging,
      COALESCE((SELECT jsonb_agg(jsonb_build_object('date',date,'amount',amount,'orderCount',orders) ORDER BY date)
        FROM (SELECT due_date::text AS date,sum(balance)::text AS amount,count(DISTINCT order_id)::int AS orders
          FROM schedule_balances WHERE balance>0 AND due_date>=${today}::date AND due_date<${today}::date+30 GROUP BY due_date) d),'[]'::jsonb) AS "upcomingDaily"
    FROM foundation
  `;
}

export function companyPaymentDetailsQuery(
  scope: CompanyStatisticsScopeDto,
  input: CompanyPaymentDetailsQueryDto,
  today: string,
) {
  const view = input.view ?? 'ledger';
  let facts: Prisma.Sql;
  if (view === 'ledger') {
    facts = Prisma.sql`SELECT p.id::text,c.order_id,c.id AS contract_id,c.number,(p.received_at AT TIME ZONE 'Europe/Moscow')::date AS date,
      p.amount AS amount,NULL::numeric AS scheduled_amount,NULL::numeric AS paid_amount,NULL::int AS days_overdue,p.purpose
      FROM contract_payments p JOIN scoped_contracts c ON c.id=p.contract_id
      WHERE ${paymentPeriod(scope.period.dateFrom, scope.period.dateTo)}`;
  } else if (view === 'balance') {
    facts = Prisma.sql`SELECT c.id::text,c.order_id,c.id AS contract_id,c.number,c.contract_date AS date,c.balance AS amount,
      NULL::numeric AS scheduled_amount,NULL::numeric AS paid_amount,NULL::int AS days_overdue,NULL::text AS purpose
      FROM contract_balances c WHERE c.balance>0`;
  } else {
    const due =
      view === 'overdue'
        ? Prisma.sql`s.due_date<${today}::date`
        : view === 'dueToday'
          ? Prisma.sql`s.due_date=${today}::date`
          : Prisma.sql`s.due_date>=${today}::date AND s.due_date<${today}::date+30`;
    facts = Prisma.sql`SELECT s.id::text,c.order_id,c.id AS contract_id,c.number,s.due_date AS date,s.balance AS amount,
      s.scheduled_amount,s.paid_amount,GREATEST(${today}::date-s.due_date,0)::int AS days_overdue,NULL::text AS purpose
      FROM schedule_balances s JOIN scoped_contracts c ON c.id=s.contract_id WHERE s.balance>0 AND ${due}
      ${input.bucket ? Prisma.sql`AND ${agingCondition(today, input.bucket)}` : Prisma.empty}
      ${input.dueDate ? Prisma.sql`AND s.due_date=${input.dueDate}::date` : Prisma.empty}`;
  }
  const assigned = scope.showroomIds.filter((id) => id !== 'unassigned');
  const validShowrooms = assigned.length
    ? Prisma.sql`(SELECT count(*) FROM showrooms WHERE id IN (${Prisma.join(assigned.map((id) => Prisma.sql`${id}::uuid`))}))=${assigned.length}`
    : Prisma.sql`true`;
  const validCreators = scope.creatorIds.length
    ? Prisma.sql`(SELECT count(*) FROM users WHERE id IN (${Prisma.join(scope.creatorIds.map((id) => BigInt(id)))}))=${scope.creatorIds.length}`
    : Prisma.sql`true`;
  const page = input.page ?? 1,
    pageSize = input.pageSize ?? 25;
  // Current schedule lists start with the earliest due item; ledger is newest first.
  const order =
    view === 'ledger'
      ? Prisma.sql`date DESC,id DESC`
      : Prisma.sql`date ASC,id ASC`;
  return Prisma.sql`WITH ${companyPaymentFacts(scope)},facts AS (${facts})
    SELECT (${validShowrooms} AND ${validCreators}) AS "selectionValid",(SELECT count(*)::int FROM facts) AS total,
      (SELECT COALESCE(sum(amount),0)::text FROM facts) AS "totalAmount",
      COALESCE((SELECT jsonb_agg(to_jsonb(r) ORDER BY ${order}) FROM (
        SELECT f.id,f.order_id::text AS "orderId",f.contract_id::text AS "contractId",f.number,f.date::text,
          COALESCE(NULLIF(cu.legal_name,''),NULLIF(btrim(concat_ws(' ',cu.customer_last_name,cu.customer_first_name,cu.customer_middle_name)),'')) AS "customerName",
          sh.name AS "showroomName",concat_ws(' ',u.last_name,u.first_name,u.middle_name) AS "creatorName",f.amount::text,
          f.scheduled_amount::text AS "scheduledAmount",f.paid_amount::text AS "paidAmount",f.days_overdue AS "daysOverdue",f.purpose
        FROM facts f JOIN scoped_orders o ON o.id=f.order_id LEFT JOIN customers cu ON cu.id=o.customer_id
        LEFT JOIN showrooms sh ON sh.id=o.showroom_id JOIN users u ON u.id=o.created_by_id
        ORDER BY ${order} LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}
      ) r),'[]'::jsonb) AS data`;
}
