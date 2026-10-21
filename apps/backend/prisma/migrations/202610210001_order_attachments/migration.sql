BEGIN;

CREATE TABLE order_attachments (
  id UUID PRIMARY KEY,
  order_id UUID NOT NULL,
  uploaded_by_id BIGINT NOT NULL,
  display_name VARCHAR(255) NOT NULL,
  original_name VARCHAR(255) NOT NULL,
  media_type VARCHAR(255),
  size_bytes BIGINT NOT NULL,
  storage_reference TEXT NOT NULL,
  content_hash VARCHAR(64) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT order_attachments_order_id_foreign
    FOREIGN KEY (order_id) REFERENCES orders(id)
    ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT order_attachments_uploaded_by_id_foreign
    FOREIGN KEY (uploaded_by_id) REFERENCES users(id)
    ON DELETE RESTRICT ON UPDATE NO ACTION,
  CONSTRAINT order_attachments_storage_reference_key UNIQUE (storage_reference),
  CONSTRAINT order_attachments_display_name_check
    CHECK (length(btrim(display_name)) BETWEEN 1 AND 255),
  CONSTRAINT order_attachments_original_name_check
    CHECK (length(btrim(original_name)) BETWEEN 1 AND 255),
  CONSTRAINT order_attachments_size_bytes_check
    CHECK (size_bytes > 0),
  CONSTRAINT order_attachments_content_hash_check
    CHECK (content_hash ~ '^[0-9a-f]{64}$')
);

CREATE INDEX order_attachments_order_created_id_idx
  ON order_attachments (order_id, created_at DESC, id);
CREATE INDEX order_attachments_uploaded_by_id_idx
  ON order_attachments (uploaded_by_id);

COMMENT ON TABLE order_attachments IS
  'User-uploaded files associated with orders; file content is stored outside PostgreSQL';
COMMENT ON COLUMN order_attachments.display_name IS
  'Employee-defined name shown in the CRM and used for downloads';
COMMENT ON COLUMN order_attachments.original_name IS
  'Original uploaded filename retained for audit and extension preservation';

COMMIT;
