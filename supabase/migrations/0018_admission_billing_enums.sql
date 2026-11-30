-- 0018_admission_billing_enums.sql
-- Stage 2C: Admission billing enum types.
-- Enum types must be created in their own migration before any column uses them.

-- 1. Day counting rule for admission billing.
-- calendar_days: admission day + discharge day each count.
-- elapsed_24h: 24-hour periods from exact admission time, rounded up, min 1.
-- nights: each night counts, min 1.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'day_count_rule') THEN
    CREATE TYPE day_count_rule AS ENUM ('calendar_days', 'elapsed_24h', 'nights');
  END IF;
END $$;

-- 2. Admission as an invoice item source.
--    The source column was created in 0009 with an inline CHECK restricting it
--    to ('visit_fee', 'service', 'drug', 'manual'). Drop that constraint and
--    re-add a named one that also allows 'admission'.
DO $$
DECLARE
  conname text;
BEGIN
  SELECT con.conname INTO conname
  FROM pg_constraint con
  JOIN pg_attribute att ON att.attrelid = con.conrelid AND att.attnum = ANY(con.conkey)
  WHERE con.conrelid = 'invoice_items'::regclass
    AND con.contype = 'c'
    AND att.attname = 'source'
  LIMIT 1;

  IF conname IS NOT NULL THEN
    EXECUTE format('ALTER TABLE invoice_items DROP CONSTRAINT %I', conname);
  END IF;
END $$;

ALTER TABLE invoice_items
  ADD CONSTRAINT invoice_items_source_check
  CHECK (source IN ('visit_fee', 'service', 'drug', 'manual', 'admission'));

NOTIFY pgrst, 'reload schema';
