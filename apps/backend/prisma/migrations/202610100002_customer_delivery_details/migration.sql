BEGIN;

ALTER TABLE customers
    ADD COLUMN address TEXT,
    ADD COLUMN floor INTEGER,
    ADD COLUMN elevator VARCHAR(20);

ALTER TABLE customers ADD CONSTRAINT customers_elevator_check
    CHECK (elevator IN ('none', 'freight', 'passenger'));

COMMENT ON COLUMN customers.address IS 'Адрес заказчика; NULL если не указан';
COMMENT ON COLUMN customers.floor IS 'Этаж; NULL если не указан';
COMMENT ON COLUMN customers.elevator IS 'none — нет, freight — грузовой, passenger — не грузовой; NULL если не указан';

COMMIT;
