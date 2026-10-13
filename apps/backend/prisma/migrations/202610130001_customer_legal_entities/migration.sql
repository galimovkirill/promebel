BEGIN;

CREATE TYPE customer_type AS ENUM ('individual', 'legal_entity');

ALTER TABLE customers
  ADD COLUMN type customer_type NOT NULL DEFAULT 'individual',
  ADD COLUMN legal_name VARCHAR(255),
  ADD COLUMN inn VARCHAR(10),
  ADD COLUMN kpp VARCHAR(9),
  ADD COLUMN ogrn VARCHAR(13),
  ADD COLUMN bik VARCHAR(9),
  ADD COLUMN settlement_account VARCHAR(20),
  ADD COLUMN bank_name VARCHAR(255),
  ADD COLUMN director_name VARCHAR(255),
  ALTER COLUMN customer_first_name DROP NOT NULL,
  ALTER COLUMN customer_last_name DROP NOT NULL,
  ALTER COLUMN phone_number DROP NOT NULL;

ALTER TABLE customers ADD CONSTRAINT customers_type_fields_check CHECK (
  (
    type = 'individual' AND
    customer_first_name IS NOT NULL AND btrim(customer_first_name) <> '' AND
    customer_last_name IS NOT NULL AND btrim(customer_last_name) <> '' AND
    phone_number IS NOT NULL AND btrim(phone_number) <> '' AND
    legal_name IS NULL AND inn IS NULL AND kpp IS NULL AND ogrn IS NULL AND
    bik IS NULL AND settlement_account IS NULL AND bank_name IS NULL AND
    director_name IS NULL
  ) OR (
    type = 'legal_entity' AND
    customer_first_name IS NULL AND customer_last_name IS NULL AND
    customer_middle_name IS NULL AND phone_number IS NULL AND email IS NULL AND
    passport_number IS NULL AND passport_issued_by IS NULL AND
    legal_name IS NOT NULL AND btrim(legal_name) <> '' AND
    inn ~ '^[0-9]{10}$' AND kpp ~ '^[0-9]{9}$' AND
    ogrn ~ '^[0-9]{13}$' AND bik ~ '^[0-9]{9}$' AND
    settlement_account ~ '^[0-9]{20}$' AND
    bank_name IS NOT NULL AND btrim(bank_name) <> '' AND
    director_name IS NOT NULL AND btrim(director_name) <> ''
  )
);

CREATE INDEX customers_legal_name_id_idx
  ON customers (legal_name, id)
  WHERE type = 'legal_entity';

CREATE FUNCTION prevent_linked_customer_type_change()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.type <> NEW.type AND EXISTS (
    SELECT 1 FROM orders WHERE customer_id = OLD.id
  ) THEN
    RAISE EXCEPTION 'Cannot change the type of a customer with linked orders';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER customers_prevent_linked_type_change
BEFORE UPDATE OF type ON customers
FOR EACH ROW EXECUTE FUNCTION prevent_linked_customer_type_change();

COMMENT ON COLUMN customers.type IS 'individual or legal_entity; cannot change after an order is linked';
COMMENT ON COLUMN customers.director_name IS 'General director full name for a legal-entity customer';

COMMIT;
