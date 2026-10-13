BEGIN;

ALTER TABLE users DROP CONSTRAINT users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check
    CHECK (role IN (
        'admin', 'designer', 'technologist',
        'senior_technologist', 'claims_manager'
    ));

COMMENT ON COLUMN users.role IS
    'admin, designer, technologist, senior_technologist, claims_manager; administration remains admin-only';

COMMIT;
