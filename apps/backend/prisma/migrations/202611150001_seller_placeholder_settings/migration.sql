-- Additive: existing settings and all historical document snapshots are preserved.
BEGIN;

ALTER TABLE "factory_settings"
  ADD COLUMN "seller_inn_kpp" VARCHAR(255),
  ADD COLUMN "seller_ogrn" VARCHAR(255),
  ADD COLUMN "seller_bik" VARCHAR(255),
  ADD COLUMN "seller_correspondent_account" VARCHAR(255),
  ADD COLUMN "seller_settlement_account" VARCHAR(255),
  ADD COLUMN "seller_bank_name" VARCHAR(255),
  ADD COLUMN "seller_legal_address" VARCHAR(1000),
  ADD COLUMN "seller_phone_numbers" VARCHAR(255);

COMMIT;
