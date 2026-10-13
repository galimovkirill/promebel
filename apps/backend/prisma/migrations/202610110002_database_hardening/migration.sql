BEGIN;

-- IDs are generated with randomUUID() by the application. Invalid legacy IDs
-- deliberately make this migration fail instead of being discarded silently.
ALTER TABLE orders DROP CONSTRAINT orders_customer_id_foreign;
ALTER TABLE customers ALTER COLUMN id TYPE UUID USING id::uuid;
ALTER TABLE orders
  ALTER COLUMN id TYPE UUID USING id::uuid,
  ALTER COLUMN customer_id TYPE UUID USING customer_id::uuid;
ALTER TABLE orders ADD CONSTRAINT orders_customer_id_foreign
  FOREIGN KEY (customer_id) REFERENCES customers(id)
  ON DELETE RESTRICT ON UPDATE NO ACTION;

-- All orders created by the current application have these values. Historical
-- incomplete rows must be repaired explicitly before this migration is run.
ALTER TABLE orders
  ALTER COLUMN contract_number SET NOT NULL,
  ALTER COLUMN product_cost SET NOT NULL;

ALTER TABLE orders
  DROP CONSTRAINT orders_installment_details_complete_check,
  ADD CONSTRAINT orders_installment_details_complete_check CHECK (
    (
      NOT has_installment AND
      installment_period IS NULL AND
      installment_sum IS NULL AND
      installment_monthly_payment IS NULL
    ) OR (
      has_installment AND
      installment_period IS NOT NULL AND
      installment_sum IS NOT NULL AND
      installment_monthly_payment IS NOT NULL AND
      installment_sum = product_cost - prepayment AND
      installment_monthly_payment = round(installment_sum / installment_period, 2)
    )
  ),
  ADD CONSTRAINT orders_contract_number_installment_suffix_check CHECK (
    has_installment = (right(contract_number, 2) = '/Р')
  );

ALTER TABLE orders
  DROP CONSTRAINT orders_lifting_cost_check,
  ADD CONSTRAINT orders_lifting_cost_check CHECK (
    lifting_cost >= 0 AND lifting_cost <> 'NaN'::numeric
  );

ALTER TABLE factory_settings
  DROP CONSTRAINT factory_settings_installment_max_value_check,
  ADD CONSTRAINT factory_settings_installment_max_value_check CHECK (
    installment_max_value >= 0 AND installment_max_value <> 'NaN'::numeric
  );

ALTER TABLE customers
  ADD COLUMN version INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ADD CONSTRAINT customers_version_nonnegative CHECK (version >= 0);

ALTER TABLE orders
  ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE INDEX customers_name_id_idx
  ON customers (customer_last_name, customer_first_name, id);
CREATE INDEX orders_created_at_id_idx ON orders (created_at DESC, id DESC);
CREATE INDEX users_created_at_id_idx ON users (created_at DESC, id DESC);

CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA public;
CREATE INDEX customers_search_trgm_idx ON customers USING GIN (
  (
    lower(translate(
      coalesce(customer_last_name, '') || ' ' ||
      coalesce(customer_first_name, '') || ' ' ||
      coalesce(customer_middle_name, '') || ' ' ||
      coalesce(phone_number, '') || ' ' ||
      coalesce(email, ''),
      'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ',
      'абвгдеёжзийклмнопрстуфхцчшщъыьэюя'
    ))
  ) public.gin_trgm_ops
);

COMMENT ON COLUMN customers.version IS
  'Optimistic concurrency version; incremented after every application update';
COMMENT ON COLUMN customers.updated_at IS 'Time of the latest application update';
COMMENT ON COLUMN orders.updated_at IS 'Time of the latest application update';

COMMIT;
