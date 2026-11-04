-- Add an approval queue without rewriting existing active blacklist entries.
CREATE TABLE "blacklist_requests" (
  "id" UUID NOT NULL,
  "customer_id" UUID,
  "last_name" VARCHAR(255) NOT NULL,
  "first_name" VARCHAR(255) NOT NULL,
  "middle_name" VARCHAR(255),
  "phone_number" VARCHAR(12),
  "address" TEXT,
  "order_number" VARCHAR(255),
  "reason" TEXT NOT NULL,
  "status" VARCHAR(20) NOT NULL DEFAULT 'pending',
  "created_by_id" BIGINT NOT NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "reviewed_by_id" BIGINT,
  "reviewed_at" TIMESTAMPTZ,
  "rejection_reason" TEXT,
  "entry_id" UUID,
  CONSTRAINT "blacklist_requests_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "blacklist_requests_customer_fk" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE SET NULL ON UPDATE NO ACTION,
  CONSTRAINT "blacklist_requests_creator_fk" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
  CONSTRAINT "blacklist_requests_reviewer_fk" FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
  CONSTRAINT "blacklist_requests_entry_fk" FOREIGN KEY ("entry_id") REFERENCES "blacklist_entries"("id") ON DELETE SET NULL ON UPDATE NO ACTION,
  CONSTRAINT "blacklist_requests_last_name_check" CHECK (length(btrim("last_name")) > 0),
  CONSTRAINT "blacklist_requests_first_name_check" CHECK (length(btrim("first_name")) > 0),
  CONSTRAINT "blacklist_requests_reason_check" CHECK (length(btrim("reason")) BETWEEN 1 AND 4000),
  CONSTRAINT "blacklist_requests_phone_check" CHECK ("phone_number" IS NULL OR "phone_number" ~ '^\+7[0-9]{10}$'),
  CONSTRAINT "blacklist_requests_status_check" CHECK ("status" IN ('pending', 'approved', 'rejected')),
  CONSTRAINT "blacklist_requests_decision_check" CHECK (
    ("status" = 'pending' AND "reviewed_by_id" IS NULL AND "reviewed_at" IS NULL AND "rejection_reason" IS NULL AND "entry_id" IS NULL)
    OR ("status" = 'approved' AND "reviewed_by_id" IS NOT NULL AND "reviewed_at" IS NOT NULL AND "rejection_reason" IS NULL)
    OR ("status" = 'rejected' AND "reviewed_by_id" IS NOT NULL AND "reviewed_at" IS NOT NULL AND "entry_id" IS NULL AND "rejection_reason" IS NOT NULL AND length(btrim("rejection_reason")) BETWEEN 1 AND 4000)
  ),
  CONSTRAINT "blacklist_requests_review_time_check" CHECK ("reviewed_at" IS NULL OR "reviewed_at" >= "created_at")
);
CREATE UNIQUE INDEX "blacklist_requests_entry_key" ON "blacklist_requests"("entry_id");
CREATE INDEX "blacklist_requests_customer_idx" ON "blacklist_requests"("customer_id");
CREATE INDEX "blacklist_requests_reviewer_idx" ON "blacklist_requests"("reviewed_by_id");
CREATE INDEX "blacklist_requests_created_idx" ON "blacklist_requests"("created_at" DESC, "id" DESC);
CREATE INDEX "blacklist_requests_status_created_idx" ON "blacklist_requests"("status", "created_at" DESC, "id" DESC);
CREATE INDEX "blacklist_requests_creator_created_idx" ON "blacklist_requests"("created_by_id", "created_at" DESC, "id" DESC);
