import { Prisma } from '../../generated/prisma/client';
import type { CompanyStatisticsScopeDto } from './company-statistics.dto';
import {
  companyFoundationQuery,
  companyOrderWhere,
} from './company-statistics.query';
import type { CompanyBuyersQueryDto } from './company-composition.dto';

export function companyCompositionFacts(scope: CompanyStatisticsScopeDto) {
  return Prisma.sql`
    periods AS (
      SELECT 'current'::text AS key,${scope.period.dateFrom}::date AS starts,${scope.period.dateTo}::date AS ends
      ${scope.comparisonPeriod ? Prisma.sql`UNION ALL SELECT 'comparison',${scope.comparisonPeriod.dateFrom}::date,${scope.comparisonPeriod.dateTo}::date` : Prisma.empty}
    ), scoped_orders AS (SELECT o.id,o.order_date,o.customer_id FROM orders o ${companyOrderWhere(scope)}),
    period_orders AS (SELECT p.key,o.* FROM scoped_orders o JOIN periods p ON o.order_date BETWEEN p.starts AND p.ends),
    period_contracts AS (SELECT o.key,c.* FROM contracts c JOIN period_orders o ON o.id=c.order_id),
    order_values AS (SELECT o.key,o.id,o.customer_id,o.order_date,COALESCE(sum(c.total_amount),0) AS amount,
      COALESCE(sum(c.total_amount) FILTER(WHERE c.kind='services'),0) AS services
      FROM period_orders o LEFT JOIN period_contracts c ON c.order_id=o.id AND c.key=o.key GROUP BY o.key,o.id,o.customer_id,o.order_date),
    buyer_history AS (
      SELECT h.customer_id,min(h.order_date) AS first_date FROM orders h
      WHERE h.customer_id IN (SELECT DISTINCT customer_id FROM period_orders WHERE customer_id IS NOT NULL) GROUP BY h.customer_id
    ), buyers AS (
      SELECT v.key,cu.id::text AS id,
        COALESCE(NULLIF(cu.legal_name,''),NULLIF(btrim(concat_ws(' ',cu.customer_last_name,cu.customer_first_name,cu.customer_middle_name)),''),'Клиент без имени') AS name,
        CASE WHEN cu.type='legal_entity' THEN 'legalEntity' ELSE 'individual' END AS type,
        CASE WHEN h.first_date<p.starts THEN 'repeat' ELSE 'first' END AS segment,
        h.first_date::text AS "firstOrderDate",max(v.order_date)::text AS "lastOrderDate",count(*)::int AS "orderCount",sum(v.amount)::text AS "salesAmount"
      FROM order_values v JOIN customers cu ON cu.id=v.customer_id JOIN buyer_history h ON h.customer_id=cu.id JOIN periods p ON p.key=v.key
      GROUP BY v.key,cu.id,cu.legal_name,cu.customer_last_name,cu.customer_first_name,cu.customer_middle_name,cu.type,h.first_date,p.starts
    ), service_contract_values AS (
      SELECT c.key,c.id,c.total_amount,COALESCE(sum(l.line_total),0) AS lines
      FROM period_contracts c LEFT JOIN service_contract_lines l ON l.contract_id=c.id WHERE c.kind='services' GROUP BY c.key,c.id,c.total_amount
    )
  `;
}
export function companyCompositionQuery(scope: CompanyStatisticsScopeDto) {
  const summary = (key: string) => Prisma.sql`(SELECT jsonb_build_object(
    'orderCount',(SELECT count(*)::int FROM order_values WHERE key=${key}),
    'salesAmount',(SELECT COALESCE(sum(amount),0)::text FROM order_values WHERE key=${key}),
    'linkedOrderCount',(SELECT count(*)::int FROM order_values WHERE key=${key} AND customer_id IS NOT NULL),
    'withoutCustomerOrderCount',(SELECT count(*)::int FROM order_values WHERE key=${key} AND customer_id IS NULL),
    'buyerCount',(SELECT count(*)::int FROM buyers WHERE key=${key}),
    'firstBuyerCount',(SELECT count(*)::int FROM buyers WHERE key=${key} AND segment='first'),
    'repeatBuyerCount',(SELECT count(*)::int FROM buyers WHERE key=${key} AND segment='repeat'),
    'individualBuyerCount',(SELECT count(*)::int FROM buyers WHERE key=${key} AND type='individual'),
    'legalEntityBuyerCount',(SELECT count(*)::int FROM buyers WHERE key=${key} AND type='legalEntity'),
    'mattressOrderCount',(SELECT count(DISTINCT order_id)::int FROM period_contracts WHERE key=${key} AND kind='mattress'),
    'mattressContractCount',(SELECT count(*)::int FROM period_contracts WHERE key=${key} AND kind='mattress'),
    'mattressKnownQuantity',(SELECT COALESCE(sum(d.quantity),0)::int FROM period_contracts c JOIN mattress_contract_details d ON d.contract_id=c.id WHERE c.key=${key} AND c.kind='mattress'),
    'mattressMissingDetailsCount',(SELECT count(*)::int FROM period_contracts c LEFT JOIN mattress_contract_details d ON d.contract_id=c.id WHERE c.key=${key} AND c.kind='mattress' AND d.contract_id IS NULL),
    'serviceOrderCount',(SELECT count(*)::int FROM order_values WHERE key=${key} AND services>0)))`;
  return Prisma.sql`WITH foundation AS (${companyFoundationQuery(scope)}),${companyCompositionFacts(scope)}
    SELECT foundation.*,${summary('current')} AS summary,${scope.comparisonPeriod ? summary('comparison') : Prisma.sql`NULL::jsonb`} AS "comparisonSummary",
      (SELECT jsonb_agg(jsonb_build_object('kind',kind,'amount',amount,'orderCount',orders,'contractCount',contracts) ORDER BY position)
        FROM (SELECT k.kind,k.position,COALESCE(sum(c.total_amount),0)::text AS amount,count(DISTINCT c.order_id)::int AS orders,count(c.id)::int AS contracts
          FROM (VALUES('furniture',1),('mattress',2),('services',3)) k(kind,position)
          LEFT JOIN period_contracts c ON c.key='current' AND c.kind::text=k.kind GROUP BY k.kind,k.position) m) AS mix,
      (SELECT jsonb_agg(jsonb_build_object('kind',kind,'amount',amount,'orderCount',orders) ORDER BY position)
        FROM (SELECT k.kind,k.position,COALESCE(sum(l.line_total),0)::text AS amount,count(DISTINCT c.order_id) FILTER(WHERE l.line_total>0)::int AS orders
          FROM (VALUES('delivery',1),('assembly',2),('lifting',3),('other',4)) k(kind,position)
          LEFT JOIN period_contracts c ON c.key='current' AND c.kind='services'
          LEFT JOIN service_contract_lines l ON l.contract_id=c.id AND l.kind::text=k.kind GROUP BY k.kind,k.position) s) AS services,
      (SELECT jsonb_build_object('contractAmount',COALESCE(sum(total_amount),0)::text,'lineAmount',COALESCE(sum(lines),0)::text,
        'differenceAmount',COALESCE(sum(total_amount-lines),0)::text,'mismatchContractCount',count(*) FILTER(WHERE total_amount<>lines)::int)
        FROM service_contract_values WHERE key='current') AS "serviceCoverage",
      COALESCE((SELECT jsonb_agg(jsonb_build_object('series',series,'amount',amount,'contractCount',contracts,'orderCount',orders,'knownQuantity',known,
        'quantity',CASE WHEN missing>0 THEN NULL ELSE known END,'missingDetailsCount',missing) ORDER BY amount_numeric DESC,series NULLS LAST)
        FROM (SELECT NULLIF(btrim(d.series),'') AS series,sum(c.total_amount)::text AS amount,sum(c.total_amount) AS amount_numeric,count(*)::int AS contracts,
          count(DISTINCT c.order_id)::int AS orders,COALESCE(sum(d.quantity),0)::int AS known,count(*) FILTER(WHERE d.contract_id IS NULL)::int AS missing
          FROM period_contracts c LEFT JOIN mattress_contract_details d ON d.contract_id=c.id WHERE c.key='current' AND c.kind='mattress' GROUP BY NULLIF(btrim(d.series),'')) m),'[]'::jsonb) AS "mattressSeries"
    FROM foundation`;
}
export function companyBuyersQuery(
  scope: CompanyStatisticsScopeDto,
  input: CompanyBuyersQueryDto,
) {
  const where = Prisma.sql`b.key='current' ${input.segment ? Prisma.sql`AND b.segment=${input.segment}` : Prisma.empty} ${input.type ? Prisma.sql`AND b.type=${input.type}` : Prisma.empty} ${input.search ? Prisma.sql`AND position(lower(${input.search}) in lower(b.name))>0` : Prisma.empty}`;
  return Prisma.sql`WITH foundation AS (${companyFoundationQuery(scope)}),${companyCompositionFacts(scope)},filtered_buyers AS (SELECT b.* FROM buyers b WHERE ${where})
    SELECT foundation.options,(SELECT count(*)::int FROM filtered_buyers) AS total,
      (SELECT COALESCE(sum("salesAmount"::numeric),0)::text FROM filtered_buyers) AS "totalAmount",
      COALESCE((SELECT jsonb_agg(to_jsonb(r)-'key' ORDER BY r."salesAmount"::numeric DESC,r.name,r.id) FROM (
        SELECT * FROM filtered_buyers ORDER BY "salesAmount"::numeric DESC,name,id LIMIT ${input.pageSize ?? 25} OFFSET ${((input.page ?? 1) - 1) * (input.pageSize ?? 25)}
      ) r),'[]'::jsonb) AS data FROM foundation`;
}
