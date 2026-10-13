BEGIN;

LOCK TABLE customers, orders IN ACCESS EXCLUSIVE MODE;

ALTER TABLE orders
    ADD COLUMN address TEXT,
    ADD COLUMN floor INTEGER,
    ADD COLUMN elevator VARCHAR(20),
    ADD CONSTRAINT orders_elevator_check
        CHECK (elevator IN ('none', 'freight', 'passenger'));

UPDATE orders AS o
SET address = c.address, floor = c.floor, elevator = c.elevator
FROM customers AS c
WHERE o.customer_id = c.id;

ALTER TABLE customers
    DROP COLUMN address,
    DROP COLUMN floor,
    DROP COLUMN elevator;

COMMIT;
