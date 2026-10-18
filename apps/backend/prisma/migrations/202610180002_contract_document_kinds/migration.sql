BEGIN;

CREATE TYPE contract_document_kind AS ENUM ('main', 'mandatory');

ALTER TABLE contracts
  ADD COLUMN mandatory_issued_at TIMESTAMPTZ;

ALTER TABLE contract_documents
  ADD COLUMN kind contract_document_kind NOT NULL DEFAULT 'main',
  DROP CONSTRAINT contract_documents_contract_revision_key,
  ADD CONSTRAINT contract_documents_contract_kind_revision_key
    UNIQUE (contract_id, kind, revision);

COMMENT ON COLUMN contracts.mandatory_issued_at IS
  'Time when the current mandatory contract revision was generated';
COMMENT ON COLUMN contract_documents.kind IS
  'Independent revision stream: main contract or mandatory contract';

COMMIT;
