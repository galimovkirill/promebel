ALTER TABLE users
  ADD COLUMN first_name VARCHAR(255),
  ADD COLUMN last_name VARCHAR(255),
  ADD COLUMN middle_name VARCHAR(255);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM users
    WHERE cardinality(regexp_split_to_array(btrim(name), '[[:space:]]+')) < 2
  ) THEN
    RAISE EXCEPTION
      'Cannot split users.name: every existing name must contain at least a surname and first name';
  END IF;
END
$$;

WITH split_names AS (
  SELECT
    id,
    regexp_split_to_array(btrim(name), '[[:space:]]+') AS parts
  FROM users
)
UPDATE users
SET
  last_name = split_names.parts[1],
  first_name = split_names.parts[2],
  middle_name = NULLIF(
    array_to_string(split_names.parts[3:cardinality(split_names.parts)], ' '),
    ''
  )
FROM split_names
WHERE users.id = split_names.id;

ALTER TABLE users
  ALTER COLUMN first_name SET NOT NULL,
  ALTER COLUMN last_name SET NOT NULL,
  ADD CONSTRAINT users_first_name_not_blank CHECK (btrim(first_name) <> ''),
  ADD CONSTRAINT users_last_name_not_blank CHECK (btrim(last_name) <> ''),
  ADD CONSTRAINT users_middle_name_not_blank CHECK (
    middle_name IS NULL OR btrim(middle_name) <> ''
  ),
  DROP CONSTRAINT users_name_not_blank,
  DROP COLUMN name;

COMMENT ON COLUMN users.first_name IS 'Employee first name';
COMMENT ON COLUMN users.last_name IS 'Employee last name';
COMMENT ON COLUMN users.middle_name IS 'Optional employee patronymic';
