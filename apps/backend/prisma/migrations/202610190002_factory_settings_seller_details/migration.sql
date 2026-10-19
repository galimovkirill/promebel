BEGIN;

ALTER TABLE "factory_settings"
  ADD COLUMN "seller_legal_name" VARCHAR(255) NOT NULL DEFAULT 'ООО «НАИМЕНОВАНИЕ ПРОДАВЦА»',
  ADD COLUMN "seller_director_name" VARCHAR(255) NOT NULL DEFAULT 'ФИО РУКОВОДИТЕЛЯ';

COMMIT;
