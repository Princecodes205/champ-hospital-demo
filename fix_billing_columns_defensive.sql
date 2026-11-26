-- fix_billing_columns_defensive.sql
-- Defensive fix: handles whatever column state the live DB is in.
-- Checks if _naira or _kobo columns exist, adds missing ones, renames as needed.
-- Run this in Supabase SQL Editor.

-- ---------------------------------------------------------------------------
-- Helper: check current column state
-- ---------------------------------------------------------------------------
SELECT table_name, column_name, data_type
FROM information_schema.columns
WHERE table_name IN ('invoices', 'invoice_items', 'payments', 'services', 'visit_charges', 'drugs')
ORDER BY table_name, ordinal_position;

-- ---------------------------------------------------------------------------
-- invoices: ensure subtotal_naira, discount_naira, total_naira, amount_paid_naira exist
-- ---------------------------------------------------------------------------

-- If subtotal_naira doesn't exist but subtotal_kobo does, rename it.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='invoices' AND column_name='subtotal_naira')
     AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='invoices' AND column_name='subtotal_kobo') THEN
    ALTER TABLE invoices RENAME COLUMN subtotal_kobo TO subtotal_naira;
  END IF;
END $$;

-- If neither exists, add subtotal_naira.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='invoices' AND column_name='subtotal_naira')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='invoices' AND column_name='subtotal_kobo') THEN
    ALTER TABLE invoices ADD COLUMN subtotal_naira INTEGER NOT NULL DEFAULT 0;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='invoices' AND column_name='discount_naira')
     AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='invoices' AND column_name='discount_kobo') THEN
    ALTER TABLE invoices RENAME COLUMN discount_kobo TO discount_naira;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='invoices' AND column_name='discount_naira')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='invoices' AND column_name='discount_kobo') THEN
    ALTER TABLE invoices ADD COLUMN discount_naira INTEGER NOT NULL DEFAULT 0;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='invoices' AND column_name='total_naira')
     AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='invoices' AND column_name='total_kobo') THEN
    ALTER TABLE invoices RENAME COLUMN total_kobo TO total_naira;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='invoices' AND column_name='total_naira')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='invoices' AND column_name='total_kobo') THEN
    ALTER TABLE invoices ADD COLUMN total_naira INTEGER NOT NULL DEFAULT 0;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='invoices' AND column_name='amount_paid_naira')
     AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='invoices' AND column_name='amount_paid_kobo') THEN
    ALTER TABLE invoices RENAME COLUMN amount_paid_kobo TO amount_paid_naira;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='invoices' AND column_name='amount_paid_naira')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='invoices' AND column_name='amount_paid_kobo') THEN
    ALTER TABLE invoices ADD COLUMN amount_paid_naira INTEGER NOT NULL DEFAULT 0;
  END IF;
END $$;

-- Recreate CHECK invariant with naira names.
ALTER TABLE invoices DROP CONSTRAINT IF EXISTS invoices_status_amount_check;
ALTER TABLE invoices
  ADD CONSTRAINT invoices_status_amount_check CHECK (
    (status = 'paid' AND amount_paid_naira = total_naira) OR
    (status IN ('unpaid', 'void') AND amount_paid_naira = 0)
  );

-- ---------------------------------------------------------------------------
-- invoice_items: ensure unit_price_naira, line_total_naira exist
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='invoice_items' AND column_name='unit_price_naira')
     AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='invoice_items' AND column_name='unit_price_kobo') THEN
    ALTER TABLE invoice_items RENAME COLUMN unit_price_kobo TO unit_price_naira;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='invoice_items' AND column_name='unit_price_naira')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='invoice_items' AND column_name='unit_price_kobo') THEN
    ALTER TABLE invoice_items ADD COLUMN unit_price_naira INTEGER NOT NULL DEFAULT 0;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='invoice_items' AND column_name='line_total_naira')
     AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='invoice_items' AND column_name='line_total_kobo') THEN
    ALTER TABLE invoice_items RENAME COLUMN line_total_kobo TO line_total_naira;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='invoice_items' AND column_name='line_total_naira')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='invoice_items' AND column_name='line_total_kobo') THEN
    ALTER TABLE invoice_items ADD COLUMN line_total_naira INTEGER NOT NULL DEFAULT 0;
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- payments: ensure amount_naira exists
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='payments' AND column_name='amount_naira')
     AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='payments' AND column_name='amount_kobo') THEN
    ALTER TABLE payments RENAME COLUMN amount_kobo TO amount_naira;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='payments' AND column_name='amount_naira')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='payments' AND column_name='amount_kobo') THEN
    ALTER TABLE payments ADD COLUMN amount_naira INTEGER NOT NULL DEFAULT 0;
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- services: ensure unit_price_naira exists
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='services' AND column_name='unit_price_naira')
     AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='services' AND column_name='unit_price_kobo') THEN
    ALTER TABLE services RENAME COLUMN unit_price_kobo TO unit_price_naira;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='services' AND column_name='unit_price_naira')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='services' AND column_name='unit_price_kobo') THEN
    ALTER TABLE services ADD COLUMN unit_price_naira INTEGER NOT NULL DEFAULT 0;
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- visit_charges: ensure unit_price_naira exists
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='visit_charges' AND column_name='unit_price_naira')
     AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='visit_charges' AND column_name='unit_price_kobo') THEN
    ALTER TABLE visit_charges RENAME COLUMN unit_price_kobo TO unit_price_naira;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='visit_charges' AND column_name='unit_price_naira')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='visit_charges' AND column_name='unit_price_kobo') THEN
    ALTER TABLE visit_charges ADD COLUMN unit_price_naira INTEGER NOT NULL DEFAULT 0;
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- drugs: ensure unit_price_naira exists
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='drugs' AND column_name='unit_price_naira')
     AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='drugs' AND column_name='unit_price_kobo') THEN
    ALTER TABLE drugs RENAME COLUMN unit_price_kobo TO unit_price_naira;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='drugs' AND column_name='unit_price_naira')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='drugs' AND column_name='unit_price_kobo') THEN
    ALTER TABLE drugs ADD COLUMN unit_price_naira INTEGER NOT NULL DEFAULT 0;
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- Note: complete_visit is defined in fix_billing_functions.sql.
-- Do not redefine it here to avoid conflicts.
-- ---------------------------------------------------------------------------
-- Fix stock_overview: use unit_price_naira
-- ---------------------------------------------------------------------------
DROP FUNCTION IF EXISTS stock_overview(TEXT, TEXT, INTEGER, INTEGER);

CREATE OR REPLACE FUNCTION stock_overview(
  p_search TEXT DEFAULT NULL,
  p_status_filter TEXT DEFAULT NULL,
  p_page INTEGER DEFAULT 1,
  p_page_size INTEGER DEFAULT 25
)
RETURNS TABLE (
  drug_id UUID,
  name TEXT,
  strength TEXT,
  form TEXT,
  unit_price_naira INTEGER,
  reorder_level INTEGER,
  on_hand INTEGER,
  nearest_expiry DATE,
  status TEXT
) AS $$
DECLARE
  v_offset INTEGER;
BEGIN
  v_offset := (p_page - 1) * p_page_size;

  RETURN QUERY
  WITH drug_stats AS (
    SELECT
      d.id AS internal_drug_id,
      d.name AS internal_name,
      d.strength AS internal_strength,
      d.form AS internal_form,
      d.unit_price_naira AS internal_unit_price_naira,
      d.reorder_level AS internal_reorder_level,
      COALESCE((
        SELECT SUM(CASE WHEN sb.expiry_date > CURRENT_DATE THEN sb.quantity_remaining ELSE 0 END)
        FROM stock_batches sb
        WHERE sb.drug_id = d.id
      ), 0)::INTEGER AS internal_on_hand,
      (
        SELECT MIN(sb.expiry_date)
        FROM stock_batches sb
        WHERE sb.drug_id = d.id
          AND sb.expiry_date > CURRENT_DATE
          AND sb.quantity_remaining > 0
      ) AS internal_nearest_expiry
    FROM drugs d
    WHERE (p_search IS NULL OR lower(d.name) LIKE lower('%' || p_search || '%'))
  )
  SELECT
    internal_drug_id AS drug_id,
    internal_name AS name,
    internal_strength AS strength,
    internal_form AS form,
    internal_unit_price_naira AS unit_price_naira,
    internal_reorder_level AS reorder_level,
    internal_on_hand AS on_hand,
    internal_nearest_expiry AS nearest_expiry,
    CASE
      WHEN internal_on_hand = 0 THEN 'out'
      WHEN internal_on_hand <= internal_reorder_level THEN 'low'
      ELSE 'in_stock'
    END AS status
  FROM drug_stats
  WHERE (p_status_filter IS NULL OR
         (p_status_filter = 'out' AND internal_on_hand = 0) OR
         (p_status_filter = 'low' AND internal_on_hand > 0 AND internal_on_hand <= internal_reorder_level) OR
         (p_status_filter = 'in_stock' AND internal_on_hand > internal_reorder_level) OR
         (p_status_filter = 'expiring' AND internal_nearest_expiry IS NOT NULL AND internal_nearest_expiry <= CURRENT_DATE + INTERVAL '60 days') OR
         (p_status_filter = 'expired' AND internal_nearest_expiry IS NOT NULL AND internal_nearest_expiry <= CURRENT_DATE))
  ORDER BY
    CASE WHEN internal_on_hand = 0 THEN 1
         WHEN internal_on_hand <= internal_reorder_level THEN 2
         ELSE 3 END,
    internal_name
  LIMIT p_page_size OFFSET v_offset;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ---------------------------------------------------------------------------
-- Reload PostgREST schema cache
-- ---------------------------------------------------------------------------
NOTIFY pgrst, 'reload schema';

-- ---------------------------------------------------------------------------
-- Final verification
-- ---------------------------------------------------------------------------
SELECT table_name, column_name, data_type
FROM information_schema.columns
WHERE table_name IN ('invoices', 'invoice_items', 'payments', 'services', 'visit_charges', 'drugs')
ORDER BY table_name, ordinal_position;
