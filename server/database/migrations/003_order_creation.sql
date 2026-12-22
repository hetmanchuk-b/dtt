-- Baseline IDs 1..6 are reserved even on a fresh, not-yet-seeded database.
-- Reset inserts explicit baseline IDs and deliberately never rewinds this sequence.
CREATE SEQUENCE orders_id_seq AS integer OWNED BY orders.id;
SELECT setval('orders_id_seq', greatest(coalesce(max(id), 6), 6)) FROM orders;
ALTER TABLE orders ALTER COLUMN id SET DEFAULT nextval('orders_id_seq');
