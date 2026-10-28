CREATE TABLE "blacklist_entries" (
  "id" UUID NOT NULL,
  "customer_id" UUID,
  "full_name" VARCHAR(767) NOT NULL,
  "phone_number" VARCHAR(255),
  "normalized_phone" VARCHAR(32),
  "address" TEXT,
  "order_number" VARCHAR(255),
  "reason" TEXT NOT NULL,
  "created_by_id" BIGINT NOT NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "blacklist_entries_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "blacklist_entries_customer_id_foreign"
    FOREIGN KEY ("customer_id") REFERENCES "customers"("id")
    ON DELETE SET NULL ON UPDATE NO ACTION,
  CONSTRAINT "blacklist_entries_created_by_id_foreign"
    FOREIGN KEY ("created_by_id") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE NO ACTION,
  CONSTRAINT "blacklist_entries_full_name_check"
    CHECK (length(btrim("full_name")) > 0),
  CONSTRAINT "blacklist_entries_reason_check"
    CHECK (length(btrim("reason")) > 0)
);

CREATE INDEX "blacklist_entries_customer_id_idx"
  ON "blacklist_entries"("customer_id");
CREATE INDEX "blacklist_entries_normalized_phone_idx"
  ON "blacklist_entries"("normalized_phone");
CREATE INDEX "blacklist_entries_created_by_id_idx"
  ON "blacklist_entries"("created_by_id");
CREATE INDEX "blacklist_entries_created_at_id_idx"
  ON "blacklist_entries"("created_at" DESC, "id" DESC);
