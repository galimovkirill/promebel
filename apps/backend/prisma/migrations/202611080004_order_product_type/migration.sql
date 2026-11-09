ALTER TABLE orders ADD COLUMN product_type VARCHAR(20);
ALTER TABLE orders ADD CONSTRAINT orders_product_type_check
  CHECK (product_type IN ('cabinetFurniture', 'bed'));
