BEGIN;

-- Lock before checking so a concurrent old application cannot insert a reversal
-- between the preflight and removal. Existing rows must never be reinterpreted.
LOCK TABLE contract_payments IN ACCESS EXCLUSIVE MODE;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM contract_payments WHERE direction = 'refund') THEN
    RAISE EXCEPTION 'Payment reversals exist; removal requires a separately approved data cleanup. No payments have been changed.';
  END IF;
END $$;

ALTER TABLE contract_payments
  DROP CONSTRAINT contract_payments_reversal_shape_check,
  DROP CONSTRAINT contract_payments_reverses_id_fkey,
  DROP CONSTRAINT contract_payments_reverses_id_key,
  DROP COLUMN reverses_id,
  DROP COLUMN direction;

DROP TYPE contract_payment_direction;

COMMENT ON TABLE contract_payments IS
  'Money received for a contract; contractual prepayment is stored on contracts';
COMMENT ON TABLE installment_payment_allocations IS
  'Auditable allocation of installment payments to schedule rows';

COMMIT;
