import { Prisma } from '../../generated/prisma/client';
import type { CompanyStatisticsScopeDto } from './company-statistics.dto';
import {
  companyOptionsQuery,
  companyOrderWhere,
} from './company-statistics.query';

function companyCompositionFacts(scope: CompanyStatisticsScopeDto) {
  return Prisma.sql`
    periods AS (
      SELECT 'current'::text AS key,${scope.period.dateFrom}::date AS starts,${scope.period.dateTo}::date AS ends
    ), scoped_orders AS (SELECT o.id,o.order_date,o.customer_id FROM orders o ${companyOrderWhere(scope)}),
    period_orders AS (SELECT p.key,o.* FROM scoped_orders o JOIN periods p ON o.order_date BETWEEN p.starts AND p.ends),
    period_contracts AS (SELECT o.key,c.* FROM contracts c JOIN period_orders o ON o.id=c.order_id),
    order_values AS (SELECT key,id,customer_id FROM period_orders),
    buyer_history AS (
      SELECT h.customer_id,min(h.order_date) AS first_date FROM orders h
      WHERE h.customer_id IN (SELECT DISTINCT customer_id FROM period_orders WHERE customer_id IS NOT NULL) GROUP BY h.customer_id
    ), buyers AS (
      SELECT v.key,cu.id::text AS id,
        CASE WHEN cu.type='legal_entity' THEN 'legalEntity' ELSE 'individual' END AS type,
        CASE WHEN h.first_date<p.starts THEN 'repeat' ELSE 'first' END AS segment
      FROM order_values v JOIN customers cu ON cu.id=v.customer_id JOIN buyer_history h ON h.customer_id=cu.id JOIN periods p ON p.key=v.key
      GROUP BY v.key,cu.id,cu.type,h.first_date,p.starts
    )
  `;
}
export function companyCompositionQuery(scope: CompanyStatisticsScopeDto) {
  const summary = (key: string) => Prisma.sql`(SELECT jsonb_build_object(
    'orderCount',(SELECT count(*)::int FROM order_values WHERE key=${key}),
    'linkedOrderCount',(SELECT count(*)::int FROM order_values WHERE key=${key} AND customer_id IS NOT NULL),
    'withoutCustomerOrderCount',(SELECT count(*)::int FROM order_values WHERE key=${key} AND customer_id IS NULL),
    'buyerCount',(SELECT count(*)::int FROM buyers WHERE key=${key}),
    'firstBuyerCount',(SELECT count(*)::int FROM buyers WHERE key=${key} AND segment='first'),
    'repeatBuyerCount',(SELECT count(*)::int FROM buyers WHERE key=${key} AND segment='repeat'),
    'individualBuyerCount',(SELECT count(*)::int FROM buyers WHERE key=${key} AND type='individual'),
    'legalEntityBuyerCount',(SELECT count(*)::int FROM buyers WHERE key=${key} AND type='legalEntity'),
    'mattressOrderCount',(SELECT count(DISTINCT order_id)::int FROM period_contracts WHERE key=${key} AND kind='mattress')))`;
  return Prisma.sql`WITH foundation AS (${companyOptionsQuery()}),${companyCompositionFacts(scope)}
    SELECT foundation.*,${summary('current')} AS summary,
      COALESCE((SELECT jsonb_agg(jsonb_build_object('series',series,'amount',amount,'contractCount',contracts,'orderCount',orders,'knownQuantity',known,
        'quantity',CASE WHEN missing>0 THEN NULL ELSE known END,'missingDetailsCount',missing) ORDER BY amount_numeric DESC,series NULLS LAST)
        FROM (SELECT NULLIF(btrim(d.series),'') AS series,sum(c.total_amount)::text AS amount,sum(c.total_amount) AS amount_numeric,count(*)::int AS contracts,
          count(DISTINCT c.order_id)::int AS orders,COALESCE(sum(d.quantity),0)::int AS known,count(*) FILTER(WHERE d.contract_id IS NULL)::int AS missing
          FROM period_contracts c LEFT JOIN mattress_contract_details d ON d.contract_id=c.id WHERE c.key='current' AND c.kind='mattress' GROUP BY NULLIF(btrim(d.series),'')) m),'[]'::jsonb) AS "mattressSeries"
    FROM foundation`;
}
