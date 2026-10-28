ALTER TABLE "blacklist_entries"
  ADD COLUMN "last_name" VARCHAR(255),
  ADD COLUMN "first_name" VARCHAR(255),
  ADD COLUMN "middle_name" VARCHAR(255);

UPDATE "blacklist_entries" AS entry
SET
  "last_name" = customer."customer_last_name",
  "first_name" = customer."customer_first_name",
  "middle_name" = customer."customer_middle_name"
FROM "customers" AS customer
WHERE entry."customer_id" = customer."id"
  AND customer."type" = 'individual'
  AND customer."customer_last_name" IS NOT NULL
  AND customer."customer_first_name" IS NOT NULL;

WITH parsed AS (
  SELECT
    "id",
    regexp_split_to_array(btrim("full_name"), E'\\s+') AS parts
  FROM "blacklist_entries"
  WHERE "last_name" IS NULL OR "first_name" IS NULL
)
UPDATE "blacklist_entries" AS entry
SET
  "last_name" = COALESCE(NULLIF(parsed.parts[1], ''), 'Не указано'),
  "first_name" = COALESCE(NULLIF(parsed.parts[2], ''), 'Не указано'),
  "middle_name" = NULLIF(
    array_to_string(parsed.parts[3:array_length(parsed.parts, 1)], ' '),
    ''
  )
FROM parsed
WHERE entry."id" = parsed."id";

ALTER TABLE "blacklist_entries"
  ALTER COLUMN "last_name" SET NOT NULL,
  ALTER COLUMN "first_name" SET NOT NULL,
  ADD CONSTRAINT "blacklist_entries_last_name_check"
    CHECK (length(btrim("last_name")) > 0),
  ADD CONSTRAINT "blacklist_entries_first_name_check"
    CHECK (length(btrim("first_name")) > 0),
  DROP CONSTRAINT "blacklist_entries_full_name_check",
  DROP COLUMN "full_name";
