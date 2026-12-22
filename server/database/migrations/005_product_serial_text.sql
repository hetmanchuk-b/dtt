-- Preserve existing identifiers verbatim while allowing nonnumeric serial text.
ALTER TABLE products DROP CONSTRAINT products_serial_number_check;
ALTER TABLE products ALTER COLUMN serial_number TYPE text USING serial_number::text;
-- JavaScript/HTML maxlength counts astral code points as two UTF-16 units.
-- PostgreSQL length(text) counts each as one, so add one for each astral point.
ALTER TABLE products ADD CONSTRAINT products_serial_number_check
  CHECK (
    length(serial_number) + regexp_count(serial_number, U&'[\+010000-\+10FFFF]')
    BETWEEN 1 AND 255
  );
