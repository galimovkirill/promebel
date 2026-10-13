ALTER TABLE orders ADD COLUMN version INTEGER NOT NULL DEFAULT 0;
ALTER TABLE orders ADD CONSTRAINT orders_version_nonnegative CHECK (version >= 0);
COMMENT ON COLUMN orders.version IS 'Версия заказа для защиты от перезаписи изменений другого сотрудника';
