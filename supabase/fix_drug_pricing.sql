-- supabase/fix_drug_pricing.sql
-- Idempotent fix for Stage 4 drug-pricing bug (live-SQL-Editor safe).
--
-- Root cause: migration 0010 renamed drugs.unit_price_kobo -> unit_price_naira
-- and rewrote all billing functions to use _naira columns, but Stage 4
-- migration 0014 still references the old unit_price_kobo column in
-- create_drug, set_drug_price, and stock_overview. On a live DB where 0010
-- has been applied (unit_price_naira exists, unit_price_kobo does not),
-- stock_overview raises: column d.unit_price_kobo does not exist.
--
-- Run in Supabase SQL Editor AFTER confirming live state with
-- supabase/diagnose_drugs.sql. Safe to re-run: every change is guarded by
-- IF NOT EXISTS / IF EXISTS checks.

-- ===========================================================================
-- 1. Ensure drugs.unit_price_naira exists (rename from unit_price_kobo if needed)
-- ===========================================================================

-- If unit_price_kobo exists but unit_price_naira doesn't, rename it.
DO $$
BEGIN
  IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema='public' AND table_name='drugs' AND column_name='unit_price_naira'
     )
     AND EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema='public' AND table_name='drugs' AND column_name='unit_price_kobo'
     ) THEN
    ALTER TABLE drugs RENAME COLUMN unit_price_kobo TO unit_price_naira;
  END IF;
END $$;

-- If neither exists, add unit_price_naira.
DO $$
BEGIN
  IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema='public' AND table_name='drugs' AND column_name='unit_price_naira'
     )
     AND NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema='public' AND table_name='drugs' AND column_name='unit_price_kobo'
     ) THEN
    ALTER TABLE drugs ADD COLUMN unit_price_naira INTEGER NOT NULL DEFAULT 0;
  END IF;
END $$;

-- ===========================================================================
-- 2. Recreate create_drug (insert into unit_price_naira, not unit_price_kobo)
-- ===========================================================================

DROP FUNCTION IF EXISTS create_drug(TEXT, TEXT, TEXT, INTEGER, INTEGER);

CREATE OR REPLACE FUNCTION create_drug(
  p_name TEXT,
  p_strength TEXT,
  p_form TEXT,
  p_unit_price_naira INTEGER,
  p_reorder_level INTEGER
)
RETURNS drugs AS $$
DECLARE
  v_caller_role user_role;
  v_new_drug drugs%ROWTYPE;
BEGIN
  SELECT get_my_role() INTO v_caller_role;
  IF v_caller_role <> 'owner' THEN
    RAISE EXCEPTION 'Unauthorized: Only the owner can create drugs.';
  END IF;

  IF p_unit_price_naira < 0 THEN
    RAISE EXCEPTION 'Selling price cannot be negative.';
  END IF;

  IF p_reorder_level < 0 THEN
    RAISE EXCEPTION 'Reorder level cannot be negative.';
  END IF;

  INSERT INTO drugs (
    name, strength, form, unit_price_naira, reorder_level, is_active
  )
  VALUES (
    trim(p_name), p_strength, p_form, p_unit_price_naira, p_reorder_level, true
  )
  RETURNING * INTO v_new_drug;

  RETURN v_new_drug;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ===========================================================================
-- 3. Recreate set_drug_price (set unit_price_naira, not unit_price_kobo)
-- ===========================================================================

DROP FUNCTION IF EXISTS set_drug_price(UUID, INTEGER);

CREATE OR REPLACE FUNCTION set_drug_price(
  p_id UUID,
  p_unit_price_naira INTEGER
)
RETURNS drugs AS $$
DECLARE
  v_caller_role user_role;
  v_updated drugs%ROWTYPE;
BEGIN
  SELECT get_my_role() INTO v_caller_role;
  IF v_caller_role <> 'owner' THEN
    RAISE EXCEPTION 'Unauthorized: Only the owner can change drug prices.';
  END IF;

  IF p_unit_price_naira < 0 THEN
    RAISE EXCEPTION 'Selling price cannot be negative.';
  END IF;

  UPDATE drugs
  SET unit_price_naira = p_unit_price_naira,
      updated_at = now()
  WHERE id = p_id
  RETURNING * INTO v_updated;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Drug not found.';
  END IF;

  RETURN v_updated;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ===========================================================================
-- 4. Recreate stock_overview (read d.unit_price_naira)
-- ===========================================================================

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
)
AS $$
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

-- ===========================================================================
-- 5. Recreate complete_visit (use _naira columns + normalize double-encoded JSON
--    so drug invoice lines + prescription items are written correctly)
-- ===========================================================================

DROP FUNCTION IF EXISTS complete_visit(
  uuid, text, text, text, text, uuid, jsonb
);

CREATE OR REPLACE FUNCTION complete_visit(
  p_visit_id UUID,
  p_history TEXT,
  p_examination TEXT,
  p_diagnosis TEXT,
  p_plan TEXT,
  p_doctor_id UUID,
  p_prescriptions JSONB
)
RETURNS VOID AS $$
DECLARE
  v_visit visits%ROWTYPE;
  v_patient_id UUID;
  v_existing_invoice invoices%ROWTYPE;
  v_visit_fee services%ROWTYPE;
  v_invoice_id UUID;
  v_subtotal INTEGER := 0;
  v_total INTEGER := 0;
  charge record;
  item JSONB;
  v_prescriptions JSONB;
BEGIN
  -- Lock the visit row.
  SELECT * INTO v_visit
  FROM visits
  WHERE id = p_visit_id
  FOR UPDATE;

  IF v_visit.status = 'completed' OR v_visit.status = 'cancelled' THEN
    RAISE EXCEPTION 'Visit is already %.', v_visit.status;
  END IF;

  v_patient_id := v_visit.patient_id;

  -- Idempotency: if an invoice already exists for this visit, do not create another.
  SELECT * INTO v_existing_invoice
  FROM invoices
  WHERE visit_id = p_visit_id;

  IF NOT FOUND THEN
    -- Get the active visit_fee service.
    SELECT * INTO v_visit_fee
    FROM services
    WHERE is_visit_fee = true AND is_active = true
    LIMIT 1;

    -- Create the invoice (unpaid, no payment yet).
    INSERT INTO invoices (
      patient_id, visit_id, invoice_number, status,
      subtotal_naira, discount_naira, total_naira, amount_paid_naira,
      created_by, created_at, updated_at
    )
    VALUES (
      v_patient_id,
      p_visit_id,
      'INV-' || lpad(nextval('invoice_number_seq')::text, 6, '0'),
      'unpaid',
      0, 0, 0, 0,
      auth.uid(), now(), now()
    )
    RETURNING id INTO v_invoice_id;

    -- Line 1: visit fee (consultation fee).
    IF FOUND THEN
      INSERT INTO invoice_items (
        invoice_id, description, quantity, unit_price_naira,
        line_total_naira, source
      )
      VALUES (
        v_invoice_id,
        'Consultation fee',
        1,
        v_visit_fee.unit_price_naira,
        v_visit_fee.unit_price_naira,
        'visit_fee'
      );
      v_subtotal := v_subtotal + v_visit_fee.unit_price_naira;
    END IF;

    -- Lines: visit charges.
    FOR charge IN
      SELECT vc.quantity, vc.unit_price_naira, s.name
      FROM visit_charges vc
      JOIN services s ON s.id = vc.service_id
      WHERE vc.visit_id = p_visit_id
    LOOP
      INSERT INTO invoice_items (
        invoice_id, description, quantity, unit_price_naira,
        line_total_naira, source
      )
      VALUES (
        v_invoice_id,
        charge.name,
        charge.quantity,
        charge.unit_price_naira,
        charge.quantity * charge.unit_price_naira,
        'service'
      );
      v_subtotal := v_subtotal + (charge.quantity * charge.unit_price_naira);
    END LOOP;

    -- Normalize double-encoded JSON string -> real jsonb array.
    -- The frontend sends JSON.stringify(...), which Postgres receives as a
    -- jsonb STRING scalar. Casting ::text::jsonb parses the inner content
    -- into a real array so jsonb_array_elements yields rows.
    v_prescriptions := CASE
      WHEN p_prescriptions IS NULL THEN '[]'::jsonb
      WHEN jsonb_typeof(p_prescriptions) = 'array' THEN p_prescriptions
      WHEN jsonb_typeof(p_prescriptions) = 'string' THEN
        CASE
          WHEN trim(BOTH '"' FROM p_prescriptions::text) = '' THEN '[]'::jsonb
          ELSE trim(BOTH '"' FROM p_prescriptions::text)::jsonb
        END
      ELSE '[]'::jsonb
    END;

    -- Lines: prescribed drugs (snapshot current catalog unit price).
    FOR item IN SELECT * FROM jsonb_array_elements(v_prescriptions) LOOP
      DECLARE
        v_drug_id TEXT := item->>'drug_id';
        v_qty INTEGER := (item->>'quantity')::INTEGER;
        v_unit_price INTEGER := 0;
        v_drug_name TEXT := '';
      BEGIN
        SELECT name, unit_price_naira INTO v_drug_name, v_unit_price
        FROM drugs
        WHERE id = v_drug_id::UUID;

        INSERT INTO invoice_items (
          invoice_id, description, quantity, unit_price_naira,
          line_total_naira, source, prescription_item_id
        )
        VALUES (
          v_invoice_id,
          v_drug_name || COALESCE(' ' || item->>'strength', ''),
          v_qty,
          v_unit_price,
          v_qty * v_unit_price,
          'drug',
          (item->>'drug_id')::UUID
        );
        v_subtotal := v_subtotal + (v_qty * v_unit_price);
      END;
    END LOOP;

    v_total := GREATEST(v_subtotal, 0);

    UPDATE invoices
    SET subtotal_naira = v_subtotal,
        total_naira = v_total,
        updated_at = now()
    WHERE id = v_invoice_id;
  END IF;

  -- Insert or Update Consultation.
  INSERT INTO consultations (visit_id, history, examination, diagnosis, plan, doctor_id)
  VALUES (p_visit_id, p_history, p_examination, p_diagnosis, p_plan, p_doctor_id)
  ON CONFLICT (visit_id) DO UPDATE SET
    history = EXCLUDED.history,
    examination = EXCLUDED.examination,
    diagnosis = EXCLUDED.diagnosis,
    plan = EXCLUDED.plan,
    updated_at = now();

  -- Insert Prescriptions (idempotent via the ON CONFLICT-free insert; the
  -- visit is locked so concurrent completes can't duplicate).
  FOR item IN SELECT * FROM jsonb_array_elements(v_prescriptions) LOOP
    INSERT INTO prescription_items (visit_id, drug_id, dose, frequency, duration, quantity, instructions)
    VALUES (
      p_visit_id,
      (item->>'drug_id')::UUID,
      (item->>'dose'),
      (item->>'frequency'),
      (item->>'duration'),
      (item->>'quantity')::INTEGER,
      (item->>'instructions')
    );
  END LOOP;

  -- Mark the visit as completed with payment_status = 'unpaid' (invoice not yet paid).
  UPDATE visits
  SET status = 'completed',
      completed_at = now(),
      updated_at = now(),
      payment_status = 'unpaid'
  WHERE id = p_visit_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ===========================================================================
-- 6. Reload PostgREST schema cache
-- ===========================================================================

NOTIFY pgrst, 'reload schema';

-- ===========================================================================
-- 7. Verify
-- ===========================================================================

SELECT table_name, column_name, data_type
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'drugs'
ORDER BY ordinal_position;

SELECT proname FROM pg_proc
WHERE proname IN ('create_drug', 'set_drug_price', 'stock_overview', 'complete_visit')
ORDER BY proname;
