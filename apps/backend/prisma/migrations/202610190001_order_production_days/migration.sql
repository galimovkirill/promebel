BEGIN;

ALTER TABLE orders
  ADD COLUMN production_days INTEGER NOT NULL DEFAULT 25,
  ADD CONSTRAINT orders_production_days_check CHECK (
    production_days BETWEEN 1 AND 365
  );

COMMENT ON COLUMN orders.production_days IS
  'Срок изготовления заказа в рабочих днях; значение по умолчанию для существующих и новых заказов — 25';

COMMIT;
