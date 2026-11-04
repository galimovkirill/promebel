BEGIN;

-- Prevent concurrent writes from assigning a retired role during conversion.
LOCK TABLE users IN ACCESS EXCLUSIVE MODE;

UPDATE users
SET role = 'designer'
WHERE role IN ('technologist', 'senior_technologist', 'claims_manager');

ALTER TABLE users DROP CONSTRAINT users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check
    CHECK (role IN ('admin', 'designer'));

COMMENT ON COLUMN users.role IS
    'admin, designer; administration remains admin-only';

COMMIT;
