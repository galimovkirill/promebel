BEGIN;

ALTER TABLE users DROP CONSTRAINT users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check
    CHECK (role IN ('admin', 'designer', 'technologist'));

ALTER TABLE orders DROP CONSTRAINT orders_status_check;
UPDATE orders SET status = CASE status
    WHEN 'draft' THEN 'waiting_for_assignment'
    WHEN 'confirmed' THEN 'waiting_for_manufacture'
    WHEN 'in_production' THEN 'manufacturing'
    WHEN 'ready' THEN 'waiting_for_installation'
    WHEN 'delivered' THEN 'installed'
    ELSE status END;
ALTER TABLE orders ALTER COLUMN status SET DEFAULT 'waiting_for_assignment';
-- Preserve cancelled historical orders; new orders use the six current statuses.
ALTER TABLE orders ADD CONSTRAINT orders_status_check CHECK (status IN (
    'waiting_for_assignment', 'waiting_for_manufacture', 'manufacturing',
    'waiting_for_approve_installation', 'waiting_for_installation', 'installed', 'cancelled'
));

-- The creation form has no customer field. Retain existing customer relationships.
ALTER TABLE orders ALTER COLUMN customer_id DROP NOT NULL;
-- Historical delivery/assembly costs are not product/services prices.
-- Keep unknown historical prices NULL instead of inventing or reinterpreting them.
ALTER TABLE orders ADD COLUMN product_cost NUMERIC(12, 2);
ALTER TABLE orders ADD COLUMN services_cost NUMERIC(12, 2);
ALTER TABLE orders ADD CONSTRAINT orders_product_cost_nonnegative
    CHECK (product_cost >= 0 AND product_cost <> 'NaN'::numeric);
ALTER TABLE orders ADD CONSTRAINT orders_services_cost_nonnegative
    CHECK (services_cost >= 0 AND services_cost <> 'NaN'::numeric);

COMMENT ON COLUMN users.role IS 'admin, designer, technologist; administration remains admin-only';
COMMENT ON COLUMN orders.status IS 'Six production/installation statuses; cancelled retained for historical orders';
COMMENT ON COLUMN orders.product_cost IS 'Стоимость изделия в рублях; NULL для исторических заказов без этой цены';
COMMENT ON COLUMN orders.services_cost IS 'Стоимость услуг в рублях; NULL для исторических заказов без этой цены';
COMMIT;
