CREATE TABLE orders (
  id integer PRIMARY KEY CHECK (id > 0),
  title text NOT NULL CHECK (length(title) > 0),
  date timestamptz NOT NULL,
  description text NOT NULL
);

CREATE TABLE products (
  id integer PRIMARY KEY CHECK (id > 0),
  serial_number integer NOT NULL CHECK (serial_number >= 0),
  is_new boolean NOT NULL,
  photo text NOT NULL,
  title text NOT NULL CHECK (length(title) > 0),
  type text NOT NULL CHECK (length(type) > 0),
  specification text NOT NULL,
  guarantee_start date NOT NULL,
  guarantee_end date NOT NULL CHECK (guarantee_end >= guarantee_start),
  usd_minor bigint NOT NULL CHECK (usd_minor >= 0),
  uah_minor bigint NOT NULL CHECK (uah_minor >= 0),
  default_currency text NOT NULL CHECK (default_currency IN ('USD', 'UAH')),
  order_id integer NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  date timestamptz NOT NULL
);

CREATE INDEX products_order_id_idx ON products(order_id);
CREATE INDEX products_type_idx ON products(type);

-- Numeric SUM avoids bigint overflow; pg returns these exact values as strings.
CREATE VIEW order_totals AS
SELECT o.id, count(p.id)::integer AS product_count,
       coalesce(sum(p.usd_minor), 0)::numeric AS usd_minor,
       coalesce(sum(p.uah_minor), 0)::numeric AS uah_minor
FROM orders o LEFT JOIN products p ON p.order_id = o.id
GROUP BY o.id;

-- A marker distinguishes an intentionally emptied demo from a fresh database.
CREATE TABLE demo_state (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  baseline_version integer NOT NULL,
  initialized_at timestamptz NOT NULL DEFAULT now()
);
