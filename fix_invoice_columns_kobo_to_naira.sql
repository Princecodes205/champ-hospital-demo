-- fix_invoice_columns_kobo_to_naira.sql
-- The live DB still has _kobo columns on invoices/invoice_items/payments/services/drugs/visit_charges,
-- but migration 0010_billing_to_naira.sql (which renames them to _naira) was never applied to the live DB.
-- The complete_visit function references _naira columns, so it fails with:
--   column "subtotal_naira" of relation "invoices" does not exist
--
-- Run this in Supabase SQL Editor. Each ALTER is idempotent-ish: if a column
-- is already renamed, the RENAME will error — that's fine, just means it was
-- already done. We use IF EXISTS checks where possible.

-- ---------------------------------------------------------------------------
-- 1. Check current state of invoices table columns
-- ---------------------------------------------------------------------------
SELECT column_name, data_type
FROM information_schema.columns
WHERE table_name = 'invoices'
ORDER BY ordinal_position;

-- ---------------------------------------------------------------------------
-- 2. Rename invoices._kobo -> _naira (migration 0010)
-- ---------------------------------------------------------------------------
ALTER TABLE invoices RENAME COLUMN subtotal_kobo TO subtotal_naira;
ALTER TABLE invoices RENAME COLUMN discount_kobo TO discount_naira;
ALTER TABLE invoices RENAME COLUMN total_kobo TO total_naira;
ALTER TABLE invoices RENAME COLUMN amount_paid_kobo TO amount_paid_naira;

-- Recreate the CHECK invariant with naira column names.
ALTER TABLE invoices DROP CONSTRAINT IF EXISTS invoices_status_amount_check;
ALTER TABLE invoices
  ADD CONSTRAINT invoices_status_amount_check CHECK (
    (status = 'paid' AND amount_paid_naira = total_naira) OR
    (status IN ('unpaid', 'void') AND amount_paid_naira = 0)
  );

-- ---------------------------------------------------------------------------
-- 3. Rename invoice_items._kobo -> _naira
-- ---------------------------------------------------------------------------
ALTER TABLE invoice_items RENAME COLUMN unit_price_kobo TO unit_price_naira;
ALTER TABLE invoice_items RENAME COLUMN line_total_kobo TO line_total_naira;

-- ---------------------------------------------------------------------------
-- 4. Rename payments._kobo -> _naira
-- ---------------------------------------------------------------------------
ALTER TABLE payments RENAME COLUMN amount_kobo TO amount_naira;

-- ---------------------------------------------------------------------------
-- 5. Rename services._kobo -> _naira
-- ---------------------------------------------------------------------------
ALTER TABLE services RENAME COLUMN unit_price_kobo TO unit_price_naira;

-- ---------------------------------------------------------------------------
-- 6. Rename visit_charges._kobo -> _naira
-- ---------------------------------------------------------------------------
ALTER TABLE visit_charges RENAME COLUMN unit_price_kobo TO unit_price_naira;

-- ---------------------------------------------------------------------------
-- 7. Rename drugs._kobo -> _naira
-- ---------------------------------------------------------------------------
ALTER TABLE drugs RENAME COLUMN unit_price_kobo TO unit_price_naira;

-- ---------------------------------------------------------------------------
-- 8. Verify final state
-- ---------------------------------------------------------------------------
SELECT column_name, data_type
FROM information_schema.columns
WHERE table_name = 'invoices'
ORDER BY ordinal_position;

-- ---------------------------------------------------------------------------
-- 9. Reload PostgREST schema cache
-- ---------------------------------------------------------------------------
NOTIFY pgrst, 'reload schema';
