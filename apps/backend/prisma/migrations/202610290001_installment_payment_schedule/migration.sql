ALTER TABLE "installment_plans"
  ADD COLUMN "first_payment_date" DATE;

CREATE TABLE "installment_schedule_items" (
  "id" UUID NOT NULL,
  "contract_id" UUID NOT NULL,
  "sequence" SMALLINT NOT NULL,
  "due_date" DATE NOT NULL,
  "amount" NUMERIC(12, 2) NOT NULL,

  CONSTRAINT "installment_schedule_items_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "installment_schedule_items_contract_id_foreign"
    FOREIGN KEY ("contract_id") REFERENCES "installment_plans"("contract_id")
    ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT "installment_schedule_items_contract_sequence_key"
    UNIQUE ("contract_id", "sequence"),
  CONSTRAINT "installment_schedule_items_contract_due_date_key"
    UNIQUE ("contract_id", "due_date"),
  CONSTRAINT "installment_schedule_items_sequence_positive"
    CHECK ("sequence" > 0),
  CONSTRAINT "installment_schedule_items_amount_nonnegative"
    CHECK ("amount" >= 0 AND "amount" <> 'NaN'::numeric)
);

CREATE INDEX "installment_schedule_items_due_date_idx"
  ON "installment_schedule_items"("due_date");

CREATE TABLE "installment_payment_allocations" (
  "payment_id" UUID NOT NULL,
  "schedule_item_id" UUID NOT NULL,
  "amount" NUMERIC(12, 2) NOT NULL,
  "selected" BOOLEAN NOT NULL DEFAULT false,

  CONSTRAINT "installment_payment_allocations_pkey"
    PRIMARY KEY ("payment_id", "schedule_item_id"),
  CONSTRAINT "installment_payment_allocations_payment_id_foreign"
    FOREIGN KEY ("payment_id") REFERENCES "contract_payments"("id")
    ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT "installment_payment_allocations_schedule_item_id_foreign"
    FOREIGN KEY ("schedule_item_id") REFERENCES "installment_schedule_items"("id")
    ON DELETE RESTRICT ON UPDATE NO ACTION,
  CONSTRAINT "installment_payment_allocations_amount_positive"
    CHECK ("amount" > 0 AND "amount" <> 'NaN'::numeric)
);

CREATE INDEX "installment_payment_allocations_schedule_item_id_idx"
  ON "installment_payment_allocations"("schedule_item_id");

CREATE UNIQUE INDEX "installment_payment_allocations_one_selected_idx"
  ON "installment_payment_allocations"("payment_id") WHERE "selected";

CREATE FUNCTION validate_installment_schedule(p_contract_id UUID)
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
  plan_record RECORD;
  item_count INTEGER;
  item_total NUMERIC(12, 2);
  first_due_date DATE;
BEGIN
  SELECT period, financed_amount, first_payment_date
  INTO plan_record
  FROM installment_plans
  WHERE contract_id = p_contract_id;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  SELECT count(*), COALESCE(sum(amount), 0), min(due_date)
  INTO item_count, item_total, first_due_date
  FROM installment_schedule_items
  WHERE contract_id = p_contract_id;

  IF plan_record.first_payment_date IS NULL THEN
    IF item_count <> 0 THEN
      RAISE EXCEPTION 'Legacy installment plans without a first date cannot have schedule rows';
    END IF;
  ELSIF item_count <> plan_record.period
    OR item_total <> plan_record.financed_amount
    OR first_due_date <> plan_record.first_payment_date THEN
    RAISE EXCEPTION 'Installment schedule must match its plan period, financed amount and first payment date';
  END IF;
END $$;

CREATE FUNCTION validate_installment_schedule_trigger()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM validate_installment_schedule(OLD.contract_id);
    RETURN OLD;
  END IF;
  PERFORM validate_installment_schedule(NEW.contract_id);
  RETURN NEW;
END $$;

CREATE CONSTRAINT TRIGGER installment_plans_schedule_check
AFTER INSERT OR UPDATE ON installment_plans
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION validate_installment_schedule_trigger();

CREATE CONSTRAINT TRIGGER installment_schedule_items_plan_check
AFTER INSERT OR UPDATE OR DELETE ON installment_schedule_items
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION validate_installment_schedule_trigger();

CREATE FUNCTION validate_installment_payment_allocation(p_payment_id UUID)
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
  payment_record RECORD;
  allocation_total NUMERIC(12, 2);
  selected_count INTEGER;
  wrong_contract_count INTEGER;
BEGIN
  SELECT id, contract_id, amount, purpose
  INTO payment_record
  FROM contract_payments
  WHERE id = p_payment_id;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  SELECT
    COALESCE(sum(allocation.amount), 0),
    count(*) FILTER (WHERE allocation.selected),
    count(*) FILTER (WHERE item.contract_id <> payment_record.contract_id)
  INTO allocation_total, selected_count, wrong_contract_count
  FROM installment_payment_allocations allocation
  JOIN installment_schedule_items item ON item.id = allocation.schedule_item_id
  WHERE allocation.payment_id = p_payment_id;

  IF payment_record.purpose = 'Рассрочка' OR allocation_total > 0 THEN
    IF allocation_total <> payment_record.amount
      OR selected_count <> 1
      OR wrong_contract_count <> 0 THEN
      RAISE EXCEPTION 'Installment payment allocations must match the payment amount and contract';
    END IF;
  END IF;
END $$;

CREATE FUNCTION validate_installment_payment_allocation_trigger()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  payment_id UUID;
BEGIN
  IF TG_TABLE_NAME = 'contract_payments' THEN
    payment_id := NEW.id;
  ELSIF TG_OP = 'DELETE' THEN
    payment_id := OLD.payment_id;
  ELSE
    payment_id := NEW.payment_id;
  END IF;
  PERFORM validate_installment_payment_allocation(payment_id);
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END $$;

CREATE CONSTRAINT TRIGGER installment_payment_allocations_payment_check
AFTER INSERT OR UPDATE OR DELETE ON installment_payment_allocations
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION validate_installment_payment_allocation_trigger();

CREATE CONSTRAINT TRIGGER contract_payments_installment_allocation_check
AFTER INSERT OR UPDATE ON contract_payments
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION validate_installment_payment_allocation_trigger();

COMMENT ON COLUMN "installment_plans"."first_payment_date" IS
  'First scheduled payment date; NULL only for legacy installment plans awaiting schedule generation';
COMMENT ON TABLE "installment_schedule_items" IS
  'Immutable contractual installment obligations generated from the order date and installment terms';
COMMENT ON TABLE "installment_payment_allocations" IS
  'Auditable allocation of installment receipts and refunds to schedule rows';
