ALTER TABLE orders
  ADD COLUMN prepayment NUMERIC(12, 2) NOT NULL DEFAULT 0.00;

ALTER TABLE orders
  ALTER COLUMN prepayment DROP DEFAULT,
  ADD CONSTRAINT orders_prepayment_nonnegative
    CHECK (prepayment >= 0 AND prepayment <> 'NaN'::numeric),
  ADD CONSTRAINT orders_prepayment_not_above_product_cost
    CHECK (product_cost IS NULL OR prepayment <= product_cost);

COMMENT ON COLUMN orders.prepayment IS
  'Предоплата в рублях; для исторических заказов при миграции установлено 0.00';
