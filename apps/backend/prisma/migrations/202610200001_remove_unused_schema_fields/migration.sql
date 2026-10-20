BEGIN;

DROP TABLE "furniture_contract_details";

ALTER TABLE "users"
  DROP COLUMN "photo";

ALTER TABLE "contract_payments"
  DROP COLUMN "salon_id";

ALTER TABLE "contracts"
  DROP COLUMN "template_version";

COMMIT;
