BEGIN;

-- Keep existing assignments. Only orders with missing links receive the
-- clearly marked migration fallback; no order/contract/payment is deleted.
LOCK TABLE orders IN ACCESS EXCLUSIVE MODE;

DO $$
DECLARE
  fallback_customer_id UUID;
  fallback_showroom_id UUID;
BEGIN
  IF EXISTS (SELECT 1 FROM orders WHERE customer_id IS NULL) THEN
    fallback_customer_id := gen_random_uuid();
    INSERT INTO customers (
      id, customer_first_name, customer_last_name, phone_number
    ) VALUES (
      fallback_customer_id, 'Не указан', 'Покупатель до миграции', '+70000000000'
    );
    UPDATE orders SET customer_id = fallback_customer_id WHERE customer_id IS NULL;
  END IF;

  IF EXISTS (SELECT 1 FROM orders WHERE showroom_id IS NULL) THEN
    fallback_showroom_id := gen_random_uuid();
    INSERT INTO showrooms (id, code, name, is_active)
    VALUES (
      fallback_showroom_id, 'MIG-' || upper(left(replace(fallback_showroom_id::text, '-', ''), 28)),
      'Салон до миграции', true
    );
    UPDATE orders SET showroom_id = fallback_showroom_id WHERE showroom_id IS NULL;
  END IF;
END $$;

ALTER TABLE orders
  ALTER COLUMN customer_id SET NOT NULL,
  ALTER COLUMN showroom_id SET NOT NULL;

COMMENT ON COLUMN orders.customer_id IS 'Required customer assigned to the order';
COMMENT ON COLUMN orders.showroom_id IS 'Required showroom where the order was registered';

COMMIT;
