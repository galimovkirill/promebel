CREATE TABLE "contract_template_revisions" (
  "template_id" VARCHAR(64) NOT NULL,
  "version" INTEGER NOT NULL,
  "storage_reference" VARCHAR(100) NOT NULL,
  "content_hash" VARCHAR(64) NOT NULL,
  "published_at" TIMESTAMPTZ,
  "recorded_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "published_by_id" BIGINT,
  "publisher_name" VARCHAR(255),
  "original_filename" VARCHAR(255),
  "change_note" VARCHAR(1000),
  "restored_from_version" INTEGER,
  CONSTRAINT "contract_template_revisions_pkey" PRIMARY KEY ("template_id", "version"),
  CONSTRAINT "contract_template_revisions_version_check" CHECK ("version" >= 0),
  CONSTRAINT "contract_template_revisions_restore_check" CHECK ("restored_from_version" IS NULL OR "restored_from_version" >= 0),
  CONSTRAINT "contract_template_revisions_template_fk" FOREIGN KEY ("template_id") REFERENCES "contract_template_states"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
  CONSTRAINT "contract_template_revisions_publisher_fk" FOREIGN KEY ("published_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION
);

CREATE INDEX "contract_template_revisions_publisher_idx" ON "contract_template_revisions"("published_by_id");

-- Only current managed states are known. Do not fabricate previous history or authors.
INSERT INTO "contract_template_revisions" (
  "template_id", "version", "storage_reference", "content_hash", "published_at"
)
SELECT "id", "version", "storage_reference", "content_hash", "updated_at"
FROM "contract_template_states";
