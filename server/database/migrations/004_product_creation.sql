-- Reserve baseline IDs 1..20 even before seed; existing IDs are never changed.
-- Reset uses explicit baseline IDs and never rewinds this sequence.
CREATE SEQUENCE products_id_seq AS integer OWNED BY products.id;
SELECT setval('products_id_seq', greatest(coalesce(max(id), 20), 20)) FROM products;
ALTER TABLE products ALTER COLUMN id SET DEFAULT nextval('products_id_seq');
