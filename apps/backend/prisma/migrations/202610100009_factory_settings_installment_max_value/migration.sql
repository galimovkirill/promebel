BEGIN;

ALTER TABLE "factory_settings"
  ADD COLUMN "installment_max_value" NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  ADD CONSTRAINT "factory_settings_installment_max_value_check"
    CHECK ("installment_max_value" >= 0);

COMMIT;
