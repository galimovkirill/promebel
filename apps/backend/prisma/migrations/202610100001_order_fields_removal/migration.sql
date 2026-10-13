BEGIN;

ALTER TABLE orders
    DROP COLUMN status,
    DROP COLUMN tech_id,
    DROP COLUMN designer_id,
    DROP COLUMN installation_at;

COMMIT;
