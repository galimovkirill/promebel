BEGIN;

ALTER TABLE "factory_settings"
  ADD COLUMN "lifting_percent" NUMERIC(5,2) NOT NULL DEFAULT 1.00,
  ADD CONSTRAINT "factory_settings_lifting_check"
    CHECK ("lifting_percent" BETWEEN 0 AND 100);

COMMIT;
