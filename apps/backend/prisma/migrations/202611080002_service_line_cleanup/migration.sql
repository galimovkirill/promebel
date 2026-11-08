BEGIN;

LOCK TABLE service_contract_lines IN ACCESS EXCLUSIVE MODE;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM service_contract_lines
    WHERE description IS NOT NULL
       OR quantity <> 1
       OR unit_price <> line_total
  ) THEN
    RAISE EXCEPTION 'Service-line cleanup requires null descriptions, unit quantities and unit prices equal to totals. Existing data was not changed.';
  END IF;
END $$;

ALTER TABLE service_contract_lines
  DROP CONSTRAINT service_contract_lines_quantity_positive,
  DROP CONSTRAINT service_contract_lines_amounts_nonnegative,
  DROP CONSTRAINT service_contract_lines_total_check,
  DROP COLUMN description,
  DROP COLUMN quantity,
  DROP COLUMN unit_price,
  ADD CONSTRAINT service_contract_lines_total_nonnegative
    CHECK (line_total >= 0 AND line_total <> 'NaN'::numeric);

COMMIT;
