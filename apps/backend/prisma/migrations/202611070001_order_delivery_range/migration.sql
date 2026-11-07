BEGIN;
ALTER TABLE orders ADD COLUMN delivery_date_from DATE, ADD COLUMN delivery_date_to DATE;
UPDATE orders SET delivery_date_from = order_date + 30, delivery_date_to = order_date + 37;
ALTER TABLE orders
  ALTER COLUMN delivery_date_from SET NOT NULL,
  ALTER COLUMN delivery_date_to SET NOT NULL,
  ADD CONSTRAINT orders_delivery_date_range_check CHECK (delivery_date_to >= delivery_date_from);
COMMIT;
