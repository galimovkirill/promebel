-- Historical contracts keep their snapshots and remain unlinked.
ALTER TABLE mattress_contract_details
  ADD COLUMN catalogue_variant_id UUID,
  ADD COLUMN model_name VARCHAR(255),
  ADD COLUMN model_description TEXT;

ALTER TABLE mattress_contract_details
  ADD CONSTRAINT mattress_details_catalogue_variant_foreign
  FOREIGN KEY (catalogue_variant_id) REFERENCES mattress_variants(id)
  ON DELETE SET NULL ON UPDATE NO ACTION;

CREATE INDEX mattress_details_catalogue_variant_idx
  ON mattress_contract_details(catalogue_variant_id);
