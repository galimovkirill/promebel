BEGIN;
LOCK TABLE orders, contracts, service_contract_lines, contract_payments IN ACCESS EXCLUSIVE MODE;

-- Refuse unexpected legacy values rather than discarding financial data.
DO $$ BEGIN
  IF EXISTS (
    SELECT 1 FROM contracts c LEFT JOIN service_contract_lines l ON l.contract_id=c.id
    WHERE c.kind='services' GROUP BY c.id,c.total_amount
    HAVING c.total_amount <> coalesce(sum(l.line_total),0)
      OR coalesce(sum(l.line_total) FILTER(WHERE l.kind='other'),0) <> 0
  ) THEN
    RAISE EXCEPTION 'Services totals or other-service values require separate reconciliation. Existing data was not changed.';
  END IF;
END $$;

ALTER TABLE orders ADD COLUMN lifting_cost NUMERIC(12,2) NOT NULL DEFAULT 0;
ALTER TABLE orders ADD CONSTRAINT orders_lifting_cost_nonnegative
  CHECK (lifting_cost >= 0 AND lifting_cost <> 'NaN'::numeric);

UPDATE orders o SET lifting_cost=l.amount, version=o.version+1, updated_at=CURRENT_TIMESTAMP
FROM (
  SELECT c.order_id,sum(l.line_total) AS amount FROM contracts c
  JOIN service_contract_lines l ON l.contract_id=c.id
  WHERE l.kind='lifting' GROUP BY c.order_id
) l WHERE o.id=l.order_id AND l.amount<>0;

-- Payments are immutable history. Any excess becomes an overpayment.
UPDATE contracts c SET total_amount=c.total_amount-l.amount,
  version=c.version+1, issued_at=NULL, mandatory_issued_at=NULL, updated_at=CURRENT_TIMESTAMP
FROM (
  SELECT contract_id,sum(line_total) AS amount FROM service_contract_lines
  WHERE kind='lifting' GROUP BY contract_id
) l WHERE c.id=l.contract_id AND l.amount<>0;

DELETE FROM service_contract_lines WHERE kind='lifting';
ALTER TABLE service_contract_lines ADD CONSTRAINT service_contract_lines_no_lifting
  CHECK (kind <> 'lifting');
COMMIT;
