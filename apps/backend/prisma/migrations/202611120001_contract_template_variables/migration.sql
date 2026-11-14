-- Additive: historical revisions retain NULL because their values cannot be reconstructed.
ALTER TABLE contract_documents ADD COLUMN variables_snapshot JSONB;
ALTER TABLE contract_documents ADD CONSTRAINT contract_documents_variables_snapshot_object
  CHECK (variables_snapshot IS NULL OR jsonb_typeof(variables_snapshot) = 'object');

CREATE TABLE contract_template_variables (
  id UUID PRIMARY KEY,
  key VARCHAR(64) NOT NULL,
  label VARCHAR(255) NOT NULL,
  type VARCHAR(20) NOT NULL,
  value TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT contract_template_variables_key_format CHECK (key ~ '^custom_[a-z][a-z0-9_]*$'),
  CONSTRAINT contract_template_variables_label_nonblank CHECK (length(btrim(label)) > 0),
  CONSTRAINT contract_template_variables_value_valid CHECK (
    length(btrim(value)) BETWEEN 1 AND 10000 AND
    (type <> 'number' OR value ~ '^-?(0|[1-9][0-9]{0,19})(\.[0-9]{1,6})?$') AND
    (type <> 'text' OR value !~ E'[\r\n]')
  ),
  CONSTRAINT contract_template_variables_type_check CHECK (type IN ('text', 'multiline', 'number')),
  CONSTRAINT contract_template_variables_version_check CHECK (version >= 0)
);
CREATE UNIQUE INDEX contract_template_variables_key_key ON contract_template_variables(key);
-- Stable identifiers and types cannot be changed by any writer.
CREATE FUNCTION preserve_contract_template_variable_identity() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.key IS DISTINCT FROM OLD.key OR NEW.type IS DISTINCT FROM OLD.type THEN
    RAISE EXCEPTION 'Contract template variable key and type are immutable' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER contract_template_variable_identity BEFORE UPDATE ON contract_template_variables
  FOR EACH ROW EXECUTE FUNCTION preserve_contract_template_variable_identity();

CREATE TABLE contract_template_states (
  id VARCHAR(64) PRIMARY KEY,
  storage_reference VARCHAR(100) NOT NULL,
  content_hash VARCHAR(64) NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT contract_template_states_id_check CHECK (id IN ('furniture', 'installment-furniture', 'services', 'mattress', 'legal-furniture', 'legal-services', 'mandatory')),
  CONSTRAINT contract_template_states_reference_check CHECK (storage_reference ~ '^[a-f0-9]{64}\.docx$'),
  CONSTRAINT contract_template_states_hash_check CHECK (content_hash ~ '^[a-f0-9]{64}$'),
  CONSTRAINT contract_template_states_version_check CHECK (version > 0)
);
CREATE TABLE contract_template_variable_usages (
  template_id VARCHAR(64) NOT NULL,
  variable_id UUID NOT NULL,
  CONSTRAINT contract_template_variable_usages_pkey PRIMARY KEY (template_id, variable_id),
  CONSTRAINT contract_template_usages_template_fk FOREIGN KEY (template_id) REFERENCES contract_template_states(id) ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT contract_template_usages_variable_fk FOREIGN KEY (variable_id) REFERENCES contract_template_variables(id) ON DELETE RESTRICT ON UPDATE NO ACTION
);
CREATE INDEX contract_template_usages_variable_idx ON contract_template_variable_usages(variable_id);
