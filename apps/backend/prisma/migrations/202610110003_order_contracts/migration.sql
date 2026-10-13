BEGIN;

CREATE TYPE contract_kind AS ENUM ('furniture', 'mattress', 'services');
CREATE TYPE contract_payment_scheme AS ENUM ('regular', 'installment');
CREATE TYPE contract_payment_direction AS ENUM ('receipt', 'refund');
CREATE TYPE service_kind AS ENUM ('delivery', 'assembly', 'lifting', 'other');

ALTER TABLE orders ADD COLUMN number VARCHAR(255);

UPDATE orders
SET number = regexp_replace(contract_number, '(/Р)+$', '');

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM orders
    GROUP BY number
    HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION
      'Cannot derive unique order numbers: contract numbers collide after removing /Р';
  END IF;

  IF EXISTS (
    SELECT 1 FROM orders WHERE char_length(number) > 253
  ) THEN
    RAISE EXCEPTION
      'Cannot create /У service contract numbers: an order base number exceeds 253 characters';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM orders service_order
    JOIN orders existing_order
      ON existing_order.contract_number = service_order.number || '/У'
  ) THEN
    RAISE EXCEPTION
      'Cannot create service contracts: a generated /У number is already used by an existing order';
  END IF;
END $$;

ALTER TABLE orders
  ALTER COLUMN number SET NOT NULL,
  ADD CONSTRAINT orders_number_not_blank CHECK (btrim(number) <> ''),
  ADD CONSTRAINT orders_number_key UNIQUE (number);

CREATE TABLE contracts (
  id UUID PRIMARY KEY,
  order_id UUID NOT NULL,
  kind contract_kind NOT NULL,
  sequence SMALLINT NOT NULL DEFAULT 1,
  number VARCHAR(255) NOT NULL,
  contract_date DATE NOT NULL,
  total_amount NUMERIC(12, 2) NOT NULL,
  required_prepayment NUMERIC(12, 2) NOT NULL,
  payment_scheme contract_payment_scheme NOT NULL DEFAULT 'regular',
  issued_at TIMESTAMPTZ,
  customer_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  seller_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  template_version VARCHAR(100) NOT NULL DEFAULT 'legacy-v1',
  version INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT contracts_order_id_foreign FOREIGN KEY (order_id)
    REFERENCES orders(id) ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT contracts_number_key UNIQUE (number),
  CONSTRAINT contracts_order_kind_sequence_key UNIQUE (order_id, kind, sequence),
  CONSTRAINT contracts_sequence_positive CHECK (sequence > 0),
  CONSTRAINT contracts_number_not_blank CHECK (btrim(number) <> ''),
  CONSTRAINT contracts_total_amount_nonnegative CHECK (
    total_amount >= 0 AND total_amount <> 'NaN'::numeric
  ),
  CONSTRAINT contracts_required_prepayment_range CHECK (
    required_prepayment >= 0 AND
    required_prepayment <= total_amount AND
    required_prepayment <> 'NaN'::numeric
  ),
  CONSTRAINT contracts_installment_furniture_only CHECK (
    payment_scheme = 'regular' OR kind = 'furniture'
  ),
  CONSTRAINT contracts_version_nonnegative CHECK (version >= 0)
);

CREATE INDEX contracts_order_id_idx ON contracts(order_id);
CREATE INDEX contracts_created_at_id_idx ON contracts(created_at DESC, id DESC);
CREATE UNIQUE INDEX contracts_one_furniture_per_order_idx
  ON contracts(order_id) WHERE kind = 'furniture';
CREATE UNIQUE INDEX contracts_one_services_per_order_idx
  ON contracts(order_id) WHERE kind = 'services';

CREATE TABLE furniture_contract_details (
  contract_id UUID PRIMARY KEY,
  category VARCHAR(100),
  description TEXT,
  CONSTRAINT furniture_contract_details_contract_id_foreign
    FOREIGN KEY (contract_id) REFERENCES contracts(id)
    ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT furniture_contract_details_category_not_blank CHECK (
    category IS NULL OR btrim(category) <> ''
  )
);

CREATE TABLE mattress_contract_details (
  contract_id UUID PRIMARY KEY,
  series VARCHAR(255) NOT NULL,
  width_mm INTEGER NOT NULL,
  length_mm INTEGER NOT NULL,
  cover VARCHAR(255) NOT NULL,
  quantity INTEGER NOT NULL,
  unit_price NUMERIC(12, 2) NOT NULL,
  CONSTRAINT mattress_contract_details_contract_id_foreign
    FOREIGN KEY (contract_id) REFERENCES contracts(id)
    ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT mattress_contract_details_series_not_blank CHECK (btrim(series) <> ''),
  CONSTRAINT mattress_contract_details_cover_not_blank CHECK (btrim(cover) <> ''),
  CONSTRAINT mattress_contract_details_dimensions_positive CHECK (
    width_mm > 0 AND length_mm > 0
  ),
  CONSTRAINT mattress_contract_details_quantity_positive CHECK (quantity > 0),
  CONSTRAINT mattress_contract_details_unit_price_nonnegative CHECK (
    unit_price >= 0 AND unit_price <> 'NaN'::numeric
  )
);

CREATE TABLE service_contract_lines (
  id UUID PRIMARY KEY,
  contract_id UUID NOT NULL,
  kind service_kind NOT NULL,
  description TEXT,
  quantity INTEGER NOT NULL DEFAULT 1,
  unit_price NUMERIC(12, 2) NOT NULL,
  line_total NUMERIC(12, 2) NOT NULL,
  CONSTRAINT service_contract_lines_contract_id_foreign
    FOREIGN KEY (contract_id) REFERENCES contracts(id)
    ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT service_contract_lines_quantity_positive CHECK (quantity > 0),
  CONSTRAINT service_contract_lines_amounts_nonnegative CHECK (
    unit_price >= 0 AND unit_price <> 'NaN'::numeric AND
    line_total >= 0 AND line_total <> 'NaN'::numeric
  ),
  CONSTRAINT service_contract_lines_total_check CHECK (
    line_total = unit_price * quantity
  )
);

CREATE INDEX service_contract_lines_contract_id_idx
  ON service_contract_lines(contract_id);

CREATE TABLE installment_plans (
  contract_id UUID PRIMARY KEY,
  period SMALLINT NOT NULL,
  financed_amount NUMERIC(12, 2) NOT NULL,
  monthly_payment NUMERIC(12, 2) NOT NULL,
  CONSTRAINT installment_plans_contract_id_foreign
    FOREIGN KEY (contract_id) REFERENCES contracts(id)
    ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT installment_plans_period_check CHECK (period BETWEEN 2 AND 8),
  CONSTRAINT installment_plans_financed_amount_nonnegative CHECK (
    financed_amount >= 0 AND financed_amount <> 'NaN'::numeric
  ),
  CONSTRAINT installment_plans_monthly_payment_nonnegative CHECK (
    monthly_payment >= 0 AND monthly_payment <> 'NaN'::numeric
  )
);

CREATE OR REPLACE FUNCTION validate_installment_plan_contract()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM contracts
    WHERE id = NEW.contract_id
      AND kind = 'furniture'
      AND payment_scheme = 'installment'
      AND NEW.financed_amount = total_amount - required_prepayment
      AND NEW.monthly_payment = round(NEW.financed_amount / NEW.period, 2)
  ) THEN
    RAISE EXCEPTION
      'Installment plans require an installment furniture contract with matching calculated amounts';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER installment_plans_contract_check
BEFORE INSERT OR UPDATE ON installment_plans
FOR EACH ROW EXECUTE FUNCTION validate_installment_plan_contract();

CREATE TABLE contract_payments (
  id UUID PRIMARY KEY,
  contract_id UUID NOT NULL,
  amount NUMERIC(12, 2) NOT NULL,
  direction contract_payment_direction NOT NULL DEFAULT 'receipt',
  received_at TIMESTAMPTZ NOT NULL,
  method VARCHAR(100),
  purpose VARCHAR(255),
  salon_id UUID,
  recorded_by_id BIGINT NOT NULL,
  reverses_id UUID,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT contract_payments_contract_id_foreign
    FOREIGN KEY (contract_id) REFERENCES contracts(id)
    ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT contract_payments_recorded_by_id_foreign
    FOREIGN KEY (recorded_by_id) REFERENCES users(id)
    ON DELETE RESTRICT ON UPDATE NO ACTION,
  CONSTRAINT contract_payments_reverses_id_fkey
    FOREIGN KEY (reverses_id) REFERENCES contract_payments(id)
    ON DELETE RESTRICT ON UPDATE NO ACTION,
  CONSTRAINT contract_payments_reverses_id_key UNIQUE (reverses_id),
  CONSTRAINT contract_payments_amount_positive CHECK (
    amount > 0 AND amount <> 'NaN'::numeric
  ),
  CONSTRAINT contract_payments_reversal_shape_check CHECK (
    (direction = 'receipt' AND reverses_id IS NULL) OR
    (direction = 'refund' AND reverses_id IS NOT NULL)
  )
);

CREATE INDEX contract_payments_contract_received_idx
  ON contract_payments(contract_id, received_at);
CREATE INDEX contract_payments_recorded_by_id_idx
  ON contract_payments(recorded_by_id);

CREATE TABLE contract_documents (
  id UUID PRIMARY KEY,
  contract_id UUID NOT NULL,
  revision INTEGER NOT NULL,
  template_version VARCHAR(100) NOT NULL,
  storage_reference TEXT NOT NULL,
  content_hash VARCHAR(128) NOT NULL,
  generated_by_id BIGINT NOT NULL,
  generated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT contract_documents_contract_id_foreign
    FOREIGN KEY (contract_id) REFERENCES contracts(id)
    ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT contract_documents_generated_by_id_foreign
    FOREIGN KEY (generated_by_id) REFERENCES users(id)
    ON DELETE RESTRICT ON UPDATE NO ACTION,
  CONSTRAINT contract_documents_contract_revision_key
    UNIQUE (contract_id, revision),
  CONSTRAINT contract_documents_revision_positive CHECK (revision > 0),
  CONSTRAINT contract_documents_template_version_not_blank CHECK (
    btrim(template_version) <> ''
  ),
  CONSTRAINT contract_documents_storage_reference_not_blank CHECK (
    btrim(storage_reference) <> ''
  ),
  CONSTRAINT contract_documents_content_hash_not_blank CHECK (
    btrim(content_hash) <> ''
  )
);

CREATE INDEX contract_documents_generated_by_id_idx
  ON contract_documents(generated_by_id);

INSERT INTO contracts (
  id,
  order_id,
  kind,
  sequence,
  number,
  contract_date,
  total_amount,
  required_prepayment,
  payment_scheme,
  customer_snapshot,
  template_version,
  created_at,
  updated_at
)
SELECT
  gen_random_uuid(),
  orders.id,
  'furniture',
  1,
  orders.contract_number,
  orders.order_date,
  orders.product_cost,
  orders.prepayment,
  CASE
    WHEN orders.has_installment THEN 'installment'::contract_payment_scheme
    ELSE 'regular'::contract_payment_scheme
  END,
  CASE
    WHEN customers.id IS NULL THEN '{}'::jsonb
    ELSE jsonb_build_object(
      'id', customers.id,
      'firstName', customers.customer_first_name,
      'lastName', customers.customer_last_name,
      'middleName', customers.customer_middle_name,
      'phoneNumber', customers.phone_number,
      'email', customers.email,
      'passportNumber', customers.passport_number,
      'passportIssuedBy', customers.passport_issued_by
    )
  END,
  'legacy-v1',
  orders.created_at,
  orders.updated_at
FROM orders
LEFT JOIN customers ON customers.id = orders.customer_id;

INSERT INTO furniture_contract_details (contract_id)
SELECT id FROM contracts WHERE kind = 'furniture';

INSERT INTO installment_plans (
  contract_id,
  period,
  financed_amount,
  monthly_payment
)
SELECT
  contracts.id,
  orders.installment_period,
  orders.installment_sum,
  orders.installment_monthly_payment
FROM contracts
JOIN orders ON orders.id = contracts.order_id
WHERE contracts.kind = 'furniture' AND orders.has_installment;

INSERT INTO contracts (
  id,
  order_id,
  kind,
  sequence,
  number,
  contract_date,
  total_amount,
  required_prepayment,
  payment_scheme,
  customer_snapshot,
  template_version,
  created_at,
  updated_at
)
SELECT
  gen_random_uuid(),
  orders.id,
  'services',
  1,
  orders.number || '/У',
  orders.order_date,
  orders.delivery_cost + orders.assembly_cost + orders.lifting_cost,
  0,
  'regular',
  furniture.customer_snapshot,
  'legacy-v1',
  orders.created_at,
  orders.updated_at
FROM orders
JOIN contracts furniture
  ON furniture.order_id = orders.id AND furniture.kind = 'furniture';

INSERT INTO service_contract_lines (
  id,
  contract_id,
  kind,
  quantity,
  unit_price,
  line_total
)
SELECT gen_random_uuid(), contracts.id, costs.kind, 1, costs.amount, costs.amount
FROM contracts
JOIN orders ON orders.id = contracts.order_id
CROSS JOIN LATERAL (
  VALUES
    ('delivery'::service_kind, orders.delivery_cost),
    ('assembly'::service_kind, orders.assembly_cost),
    ('lifting'::service_kind, orders.lifting_cost)
) AS costs(kind, amount)
WHERE contracts.kind = 'services';

COMMENT ON COLUMN orders.number IS
  'Shared base number used to derive furniture, services and mattress contract numbers';
COMMENT ON TABLE contracts IS
  'Legally separate contracts belonging to one operational order';
COMMENT ON TABLE contract_payments IS
  'Money actually received or refunded; contractual prepayment is stored on contracts';

COMMIT;
