-- 0015_fix_prescription_persistence.sql
-- Root-cause fix: prescriptions (and drug invoice lines) written by
-- save_prescriptions_draft / complete_visit do not persist because the
-- frontend sends p_prescriptions as a double-encoded JSON string
-- (JSON.stringify(...)), which arrives in Postgres as a jsonb STRING scalar,
-- not a jsonb array.
--
-- Fix: normalize the double-encoded string with ::text::jsonb so
-- jsonb_array_elements yields real rows.
--
-- Also adds missing SELECT policies on prescription_items for pharmacist and
-- owner (doctor = ALL, nurse = SELECT already exist in 0002). Writes go
-- through SECURITY DEFINER functions; reads are covered here.
--
-- Run this in Supabase SQL Editor as a NEW migration (do not edit old ones).

-- ---------------------------------------------------------------------------
-- 1. save_prescriptions_draft: accept double-encoded JSON string
-- ---------------------------------------------------------------------------

DROP FUNCTION IF EXISTS save_prescriptions_draft(uuid, jsonb);

CREATE OR REPLACE FUNCTION save_prescriptions_draft(
  p_visit_id UUID,
  p_prescriptions JSONB
)
RETURNS VOID AS $$
DECLARE
  item JSONB;
  v_prescriptions JSONB;
BEGIN
  -- Normalize double-encoded JSON string -> real jsonb array.
  v_prescriptions := CASE
    WHEN jsonb_typeof(p_prescriptions) = 'array' THEN p_prescriptions
    WHEN jsonb_typeof(p_prescriptions) = 'string' THEN p_prescriptions::text::jsonb
    ELSE '[]'::jsonb
  END;

  -- Delete existing prescriptions for this visit.
  DELETE FROM prescription_items WHERE visit_id = p_visit_id;

  -- Insert current form prescriptions.
  IF jsonb_typeof(v_prescriptions) = 'array' THEN
    FOR item IN SELECT * FROM jsonb_array_elements(v_prescriptions) LOOP
      INSERT INTO prescription_items (
        visit_id, drug_id, dose, frequency, duration, quantity, instructions
      )
      VALUES (
        p_visit_id,
        (item->>'drug_id')::UUID,
        COALESCE(item->>'dose', ''),
        COALESCE(item->>'frequency', ''),
        COALESCE(item->>'duration', ''),
        (item->>'quantity')::INTEGER,
        item->>'instructions'
      );
    END LOOP;
  END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ---------------------------------------------------------------------------
-- 2. complete_visit: accept double-encoded JSON string (faithful to 0014)
-- ---------------------------------------------------------------------------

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

  -- Mark the visit as completed with payment_status = 'unpaid' (invoice not yet paid).
  UPDATE visits
  SET status = 'completed',
      completed_at = now(),
      updated_at = now(),
      payment_status = 'unpaid'
  WHERE id = p_visit_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ---------------------------------------------------------------------------
-- 3. RLS: grant SELECT on prescription_items to pharmacist and owner
-- ---------------------------------------------------------------------------

DROP POLICY IF EXISTS "Pharmacist can read prescriptions" ON prescription_items;
CREATE POLICY "Pharmacist can read prescriptions" ON prescription_items
  FOR SELECT TO authenticated
  USING (get_my_role() = 'pharmacist');

DROP POLICY IF EXISTS "Owner can read prescriptions" ON prescription_items;
CREATE POLICY "Owner can read prescriptions" ON prescription_items
  FOR SELECT TO authenticated
  USING (get_my_role() = 'owner');

NOTIFY pgrst, 'reload schema';
