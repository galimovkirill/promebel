ALTER TABLE "orders"
  ADD COLUMN "installment_period" SMALLINT,
  ADD COLUMN "installment_sum" NUMERIC(12,2),
  ADD COLUMN "installment_monthly_payment" NUMERIC(12,2),
  ADD CONSTRAINT "orders_installment_period_check"
    CHECK ("installment_period" IS NULL OR "installment_period" BETWEEN 2 AND 8),
  ADD CONSTRAINT "orders_installment_sum_nonnegative_check"
    CHECK (
      "installment_sum" IS NULL OR
      ("installment_sum" >= 0 AND "installment_sum" <> 'NaN'::numeric)
    ),
  ADD CONSTRAINT "orders_installment_monthly_payment_nonnegative_check"
    CHECK (
      "installment_monthly_payment" IS NULL OR
      (
        "installment_monthly_payment" >= 0 AND
        "installment_monthly_payment" <> 'NaN'::numeric
      )
    ),
  ADD CONSTRAINT "orders_installment_details_complete_check"
    CHECK (
      ("installment_period" IS NULL AND "installment_sum" IS NULL AND "installment_monthly_payment" IS NULL) OR
      ("has_installment" AND "installment_period" IS NOT NULL AND "installment_sum" IS NOT NULL AND "installment_monthly_payment" IS NOT NULL)
    );
