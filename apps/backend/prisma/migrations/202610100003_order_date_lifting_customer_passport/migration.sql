BEGIN;

ALTER TABLE orders
    ADD COLUMN order_date DATE,
    ADD COLUMN lifting_cost NUMERIC(12,2) NOT NULL DEFAULT 0;

UPDATE orders
SET order_date = (created_at AT TIME ZONE 'Europe/Moscow')::date;

ALTER TABLE orders
    ALTER COLUMN order_date SET NOT NULL,
    ALTER COLUMN order_date SET DEFAULT ((CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Moscow')::date),
    ADD CONSTRAINT orders_lifting_cost_check CHECK (lifting_cost >= 0);

ALTER TABLE customers
    ADD COLUMN passport_number VARCHAR(32),
    ADD COLUMN passport_issued_by VARCHAR(255);

COMMENT ON COLUMN orders.order_date IS 'Дата оформления заказа без времени, по умолчанию текущая дата по Москве';
COMMENT ON COLUMN orders.lifting_cost IS 'Стоимость подъёма; не входит в стоимость услуг';
COMMENT ON COLUMN customers.passport_number IS 'Серия и номер паспорта; NULL если не указан';
COMMENT ON COLUMN customers.passport_issued_by IS 'Кем выдан паспорт; NULL если не указано';

COMMIT;
