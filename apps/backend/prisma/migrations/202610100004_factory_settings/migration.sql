BEGIN;

CREATE TABLE "factory_settings" (
  "id" INTEGER NOT NULL DEFAULT 1,
  "prepayment_percent" NUMERIC(5,2),
  "installment_prepayment_percent" NUMERIC(5,2),
  "assembly_percent" NUMERIC(5,2),
  "version" INTEGER NOT NULL DEFAULT 0,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "factory_settings_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "factory_settings_singleton_check" CHECK ("id" = 1),
  CONSTRAINT "factory_settings_prepayment_check" CHECK ("prepayment_percent" BETWEEN 0 AND 100),
  CONSTRAINT "factory_settings_installment_prepayment_check" CHECK ("installment_prepayment_percent" BETWEEN 0 AND 100),
  CONSTRAINT "factory_settings_assembly_check" CHECK ("assembly_percent" BETWEEN 0 AND 100),
  CONSTRAINT "factory_settings_version_check" CHECK ("version" >= 0)
);

INSERT INTO "factory_settings" ("id") VALUES (1);

COMMIT;
