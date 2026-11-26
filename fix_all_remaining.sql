-- fix_all_remaining.sql
-- Comprehensive fix for remaining issues after prescription draft fix:
-- 1. complete_visit: handle double-encoded JSON string (::text::jsonb)
-- 2. stock_overview: reference unit_price_naira instead of unit_price_kobo (0010 renamed it)
-- 3. Ensure all _kobo -> _naira column renames from migration 0010 are applied
-- Run this entire file in Supabase SQL Editor.

-- ===========================================================================
-- STEP 1: Ensure all _kobo -> _naira column renames (migration 0010) are applied
-- ===========================================================================

-- invoices
ALTER TABLE invoices RENAME COLUMN subtotal_kobo TO subtotal_naira;
ALTER TABLE invoices RENAME COLUMN discount_kobo TO discount_naira;
ALTER TABLE invoices RENAME COLUMN total_kobo TO total_naira;
ALTER TABLE invoices RENAME COLUMN amount_paid_kobo TO amount_paid_naira;

-- invoice_items
ALTER TABLE invoice_items RENAME COLUMN unit_price_kobo TO unit_price_naira;
ALTER TABLE invoice_items RENAME COLUMN line_total_kobo TO line_total_naira;

-- payments
ALTER TABLE payments RENAME COLUMN amount_kobo TO amount_naira;

-- services
ALTER TABLE services RENAME COLUMN unit_price_kobo TO unit_price_naira;

-- visit_charges
ALTER TABLE visit_charges RENAME COLUMN unit_price_kobo TO unit_price_naira;

-- drugs
ALTER TABLE drugs RENAME COLUMN unit_price_kobo TO unit_price_naira;

-- Recreate CHECK invariant with naira names.
ALTER TABLE invoices DROP CONSTRAINT IF EXISTS invoices_status_amount_check;
ALTER TABLE invoices
  ADD CONSTRAINT invoices_status_amount_check CHECK (
    (status = 'paid' AND amount_paid_naira = total_naira) OR
    (status IN ('unpaid', 'void') AND amount_paid_naira = 0)
  );

-- ===========================================================================
-- STEP 2: Fix complete_visit — handle double-encoded JSON string
-- ===========================================================================
-- The frontend sends JSON.stringify(prescriptions) which arrives as a jsonb
-- STRING scalar. The function must normalize it before jsonb_array_elements.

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
    v_prescriptions := CASE
      WHEN jsonb_typeof(p_prescriptions) = 'array' THEN p_prescriptions
      WHEN jsonb_typeof(p_prescriptions) = 'string' THEN p_prescriptions::text::jsonb
      ELSE '[]'::jsonb
    END;

    -- Lines: prescribed drugs.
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

  -- Insert Prescriptions.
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

  -- Mark the visit as completed with payment_status = 'unpaid'.
  UPDATE visits
  SET status = 'completed',
      completed_at = now(),
      updated_at = now(),
      payment_status = 'unpaid'
  WHERE id = p_visit_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ===========================================================================
-- STEP 3: Fix stock_overview — unit_price_kobo was renamed to unit_price_naira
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

-- ===========================================================================
-- STEP 4: Reload PostgREST schema cache
-- ===========================================================================
NOTIFY pgrst, 'reload schema';

-- ===========================================================================
-- STEP 5: Verify
-- ===========================================================================
SELECT 'invoices columns' AS check_type, column_name
FROM information_schema.columns
WHERE table_name = 'invoices'
ORDER BY ordinal_position;

SELECT 'drugs columns' AS check_type, column_name
FROM information_schema.columns
WHERE table_name = 'drugs'
ORDER BY ordinal_position;
