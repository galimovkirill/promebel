BEGIN;

ALTER TABLE customers
    ADD COLUMN email VARCHAR(254);

COMMENT ON COLUMN customers.email IS 'Электронная почта клиента; NULL если не указана';

COMMIT;
