BEGIN;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM orders order_record
    LEFT JOIN contracts furniture
      ON furniture.order_id = order_record.id
     AND furniture.kind = 'furniture'
    LEFT JOIN installment_plans plan
      ON plan.contract_id = furniture.id
    WHERE
      (
        furniture.id IS NULL AND (
          order_record.product_cost <> 0 OR
          order_record.prepayment <> 0 OR
          order_record.has_installment OR
          order_record.installment_period IS NOT NULL OR
          order_record.installment_sum IS NOT NULL OR
          order_record.installment_monthly_payment IS NOT NULL
        )
      ) OR
      (
        furniture.id IS NOT NULL AND (
          furniture.number <> order_record.contract_number OR
          furniture.total_amount <> order_record.product_cost OR
          furniture.required_prepayment <> order_record.prepayment OR
          (furniture.payment_scheme = 'installment') <> order_record.has_installment OR
          (
            furniture.payment_scheme = 'regular' AND (
              plan.contract_id IS NOT NULL OR
              order_record.installment_period IS NOT NULL OR
              order_record.installment_sum IS NOT NULL OR
              order_record.installment_monthly_payment IS NOT NULL
            )
          ) OR
          (
            furniture.payment_scheme = 'installment' AND (
              plan.contract_id IS NULL OR
              plan.period IS DISTINCT FROM order_record.installment_period OR
              plan.financed_amount IS DISTINCT FROM order_record.installment_sum OR
              plan.monthly_payment IS DISTINCT FROM order_record.installment_monthly_payment
            )
          )
        )
      )
  ) THEN
    RAISE EXCEPTION
      'Cannot remove legacy order fields: furniture or installment contract data does not match';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM orders order_record
    LEFT JOIN contracts services
      ON services.order_id = order_record.id
     AND services.kind = 'services'
    LEFT JOIN LATERAL (
      SELECT
        count(*) AS line_count,
        count(*) FILTER (WHERE kind = 'delivery') AS delivery_count,
        count(*) FILTER (WHERE kind = 'assembly') AS assembly_count,
        count(*) FILTER (WHERE kind = 'lifting') AS lifting_count,
        coalesce(sum(line_total) FILTER (WHERE kind = 'delivery'), 0) AS delivery_total,
        coalesce(sum(line_total) FILTER (WHERE kind = 'assembly'), 0) AS assembly_total,
        coalesce(sum(line_total) FILTER (WHERE kind = 'lifting'), 0) AS lifting_total,
        coalesce(sum(line_total), 0) AS service_total
      FROM service_contract_lines
      WHERE contract_id = services.id
    ) lines ON true
    WHERE
      services.id IS NULL OR
      lines.line_count <> 3 OR
      lines.delivery_count <> 1 OR
      lines.assembly_count <> 1 OR
      lines.lifting_count <> 1 OR
      lines.delivery_total <> order_record.delivery_cost OR
      lines.assembly_total <> order_record.assembly_cost OR
      lines.lifting_total <> order_record.lifting_cost OR
      lines.service_total <> services.total_amount
  ) THEN
    RAISE EXCEPTION
      'Cannot remove legacy order fields: service contract data does not match';
  END IF;
END $$;

ALTER TABLE orders
  DROP COLUMN contract_number,
  DROP COLUMN product_cost,
  DROP COLUMN prepayment,
  DROP COLUMN delivery_cost,
  DROP COLUMN assembly_cost,
  DROP COLUMN lifting_cost,
  DROP COLUMN has_installment,
  DROP COLUMN installment_period,
  DROP COLUMN installment_sum,
  DROP COLUMN installment_monthly_payment;

COMMENT ON TABLE orders IS
  'Operational order dossier; contractual amounts and payment terms live in contracts';

COMMIT;
