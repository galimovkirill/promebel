BEGIN;

-- Normalize the final number before enforcing uniqueness. Never rename duplicates.
UPDATE orders
SET contract_number = regexp_replace(btrim(contract_number), '(/Р)+$', '')
    || CASE WHEN has_installment THEN '/Р' ELSE '' END
WHERE contract_number IS NOT NULL;
CREATE UNIQUE INDEX orders_contract_number_key ON orders(contract_number);

-- Deployment must back up the database before removing the superseded price.
-- Existing delivery/assembly amounts are preserved; do not invent a split.
ALTER TABLE orders DROP COLUMN services_cost;

COMMENT ON COLUMN orders.contract_number IS 'Уникальный номер договора; суффикс /Р при рассрочке';
COMMENT ON COLUMN orders.has_installment IS 'Рассрочка; номер договора заканчивается на /Р';
COMMENT ON COLUMN orders.installation_at IS 'Плановые дата и время установки; интерфейс использует Europe/Moscow';
COMMIT;
