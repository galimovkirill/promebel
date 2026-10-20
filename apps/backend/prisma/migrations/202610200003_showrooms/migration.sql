BEGIN;

CREATE TABLE showrooms (
  id UUID PRIMARY KEY,
  code VARCHAR(32) NOT NULL,
  name VARCHAR(255) NOT NULL,
  address TEXT,
  phone_number VARCHAR(32),
  is_active BOOLEAN NOT NULL DEFAULT true,
  version INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT showrooms_code_key UNIQUE (code),
  CONSTRAINT showrooms_version_check CHECK (version >= 0)
);

CREATE INDEX showrooms_active_name_id_idx
  ON showrooms (is_active DESC, name, id);

ALTER TABLE orders
  ADD COLUMN showroom_id UUID,
  ADD CONSTRAINT orders_showroom_id_foreign
    FOREIGN KEY (showroom_id) REFERENCES showrooms(id)
    ON DELETE RESTRICT ON UPDATE NO ACTION;

CREATE INDEX orders_showroom_id_idx ON orders (showroom_id);

COMMENT ON TABLE showrooms IS
  'Showroom directory used to record where an order was registered';
COMMENT ON COLUMN orders.showroom_id IS
  'Showroom where the order was registered; nullable for historical orders';

COMMIT;
