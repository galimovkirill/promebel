DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM (
      SELECT phone_number FROM customers WHERE phone_number IS NOT NULL
      UNION ALL
      SELECT phone_number FROM blacklist_entries WHERE phone_number IS NOT NULL
      UNION ALL
      SELECT phone_number FROM showrooms WHERE phone_number IS NOT NULL
    ) phones
    WHERE NOT (
      phone_number ~ '^[[:space:]]*\+?[0-9()[:space:]-]+[[:space:]]*$'
      AND (
        length(regexp_replace(phone_number, '[^0-9]', '', 'g')) = 10
        OR (
          length(regexp_replace(phone_number, '[^0-9]', '', 'g')) = 11
          AND left(regexp_replace(phone_number, '[^0-9]', '', 'g'), 1) IN ('7', '8')
        )
      )
    )
  ) THEN
    RAISE EXCEPTION 'Phone migration found a non-Russian phone number';
  END IF;
END $$;

UPDATE customers
SET phone_number = '+7' || right(regexp_replace(phone_number, '[^0-9]', '', 'g'), 10)
WHERE phone_number IS NOT NULL;

UPDATE blacklist_entries
SET phone_number = '+7' || right(regexp_replace(phone_number, '[^0-9]', '', 'g'), 10)
WHERE phone_number IS NOT NULL;

UPDATE showrooms
SET phone_number = '+7' || right(regexp_replace(phone_number, '[^0-9]', '', 'g'), 10)
WHERE phone_number IS NOT NULL;

DROP INDEX "blacklist_entries_normalized_phone_idx";
ALTER TABLE blacklist_entries DROP COLUMN normalized_phone;

ALTER TABLE customers
  ALTER COLUMN phone_number TYPE VARCHAR(12),
  ADD CONSTRAINT customers_phone_number_format_check
    CHECK (phone_number IS NULL OR phone_number ~ '^\+7[0-9]{10}$');

ALTER TABLE blacklist_entries
  ALTER COLUMN phone_number TYPE VARCHAR(12),
  ADD CONSTRAINT blacklist_entries_phone_number_format_check
    CHECK (phone_number IS NULL OR phone_number ~ '^\+7[0-9]{10}$');

ALTER TABLE showrooms
  ALTER COLUMN phone_number TYPE VARCHAR(12),
  ADD CONSTRAINT showrooms_phone_number_format_check
    CHECK (phone_number IS NULL OR phone_number ~ '^\+7[0-9]{10}$');

CREATE INDEX "blacklist_entries_phone_number_idx"
  ON blacklist_entries(phone_number);

COMMENT ON COLUMN customers.phone_number IS
  'Russian phone number in canonical E.164 format +7XXXXXXXXXX; not necessarily unique';
