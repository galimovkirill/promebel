BEGIN;

ALTER TABLE orders ADD COLUMN created_by_id BIGINT;

DO $$
DECLARE
  backfill_user_id BIGINT;
BEGIN
  SELECT id INTO backfill_user_id FROM users ORDER BY id LIMIT 1;

  IF EXISTS (SELECT 1 FROM orders) AND backfill_user_id IS NULL THEN
    RAISE EXCEPTION 'Cannot backfill orders.created_by_id because no users exist';
  END IF;

  UPDATE orders SET created_by_id = backfill_user_id;
END $$;

ALTER TABLE orders
  ALTER COLUMN created_by_id SET NOT NULL,
  ADD CONSTRAINT orders_created_by_id_foreign
    FOREIGN KEY (created_by_id) REFERENCES users(id)
    ON DELETE RESTRICT ON UPDATE NO ACTION;

CREATE INDEX orders_created_by_id_idx ON orders (created_by_id);

COMMENT ON COLUMN orders.created_by_id IS
  'Employee who created the order; immutable after creation';

COMMIT;
