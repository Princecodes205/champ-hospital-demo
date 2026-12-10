-- 0020_admission_billing_functions.sql
-- Stage 2C: Admission billing functions.
-- Depends on 0018 (day_count_rule enum, invoice_items.source 'admission')
-- and 0019 (services.is_admission_fee, hospital_settings.day_count_rule,
-- visits admission fields, admission_rate_changes table).
-- All money in naira (whole units), matching the 0010 naira convention.

-- ---------------------------------------------------------------------------
-- 1. billable_days(admitted_at, end_at, rule)
--    Africa/Lagos day counting for admission billing.
-- ---------------------------------------------------------------------------
DROP FUNCTION IF EXISTS billable_days(TIMESTAMPTZ, TIMESTAMPTZ, day_count_rule);

CREATE OR REPLACE FUNCTION billable_days(
  p_admitted_at TIMESTAMPTZ,
  p_end_at TIMESTAMPTZ,
  p_rule day_count_rule
)
RETURNS INTEGER
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
DECLARE
  v_admitted_date DATE;
  v_end_date DATE;
  v_elapsed_days DOUBLE PRECISION;
  v_days INTEGER;
BEGIN
  v_admitted_date := (p_admitted_at AT TIME ZONE 'Africa/Lagos')::DATE;
  v_end_date := (p_end_at AT TIME ZONE 'Africa/Lagos')::DATE;

  CASE p_rule
    WHEN 'calendar_days' THEN
      -- Admission day and discharge day each count.
      v_days := (v_end_date - v_admitted_date) + 1;

    WHEN 'elapsed_24h' THEN
      -- 24-hour periods from the exact admission time, rounded up, min 1.
      v_elapsed_days := EXTRACT(EPOCH FROM (p_end_at - p_admitted_at)) / 86400.0;
      v_days := GREATEST(CEIL(v_elapsed_days)::INTEGER, 1);

    WHEN 'nights' THEN
      -- Each night counts, min 1.
      v_days := GREATEST(v_end_date - v_admitted_date, 1);

    ELSE
      v_days := 1;
  END CASE;

  RETURN GREATEST(v_days, 1);
END;
$$;

-- ---------------------------------------------------------------------------
-- 2. admission_charge(visit_id)
--    Callable by doctor, nurse and owner. Returns the running admission
--    charge. Uses now() while the visit is admitted, discharged_at
--    afterwards. Pharmacist cannot call (not in the role list).
-- ---------------------------------------------------------------------------
DROP FUNCTION IF EXISTS admission_charge(UUID);

CREATE OR REPLACE FUNCTION admission_charge(p_visit_id UUID)
RETURNS TABLE (
  accommodation_name TEXT,
  rule_label TEXT,
  billable_days INTEGER,
  rate_naira INTEGER,
  total_naira INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_role user_role;
  v_service_name TEXT;
  v_rate INTEGER;
  v_rule day_count_rule;
  v_admitted_at TIMESTAMPTZ;
  v_discharged_at TIMESTAMPTZ;
  v_end_at TIMESTAMPTZ;
  v_days INTEGER;
  v_total INTEGER;
  v_rule_label TEXT;
BEGIN
  -- Role check: doctor/nurse/owner only. Pharmacist cannot call.
  SELECT get_my_role() INTO v_caller_role;
  IF v_caller_role NOT IN ('doctor', 'nurse', 'owner') THEN
    RAISE EXCEPTION 'Unauthorized: only doctor, nurse or owner can view admission charges.';
  END IF;

  SELECT s.name,
         v.admission_rate_naira,
         v.admission_day_rule,
         v.admitted_at,
         v.discharged_at
  INTO v_service_name, v_rate, v_rule, v_admitted_at, v_discharged_at
  FROM visits v
  JOIN services s ON s.id = v.admission_service_id
  WHERE v.id = p_visit_id;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  v_end_at := COALESCE(v_discharged_at, now());
  v_days := billable_days(v_admitted_at, v_end_at, v_rule);
  v_total := v_days * v_rate;

  CASE v_rule
    WHEN 'calendar_days' THEN v_rule_label := 'Calendar days';
    WHEN 'elapsed_24h' THEN v_rule_label := '24-hour periods';
    WHEN 'nights' THEN v_rule_label := 'Nights';
    ELSE v_rule_label := 'Calendar days';
  END CASE;

  RETURN QUERY
  SELECT v_service_name, v_rule_label, v_days, v_rate, v_total;
END;
$$;

-- ---------------------------------------------------------------------------
-- 3. override_admission_rate(visit_id, new_rate_naira, reason)
--    OWNER ONLY, only while the visit is admitted. Appends to
--    admission_rate_changes (owner-readable only). Doctors/nurses cannot.
-- ---------------------------------------------------------------------------
DROP FUNCTION IF EXISTS override_admission_rate(UUID, INTEGER, TEXT);

CREATE OR REPLACE FUNCTION override_admission_rate(
  p_visit_id UUID,
  p_new_rate_naira INTEGER,
  p_reason TEXT
)
RETURNS admission_rate_changes
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_role user_role;
  v_visit visits%ROWTYPE;
  v_old_rate INTEGER;
  v_new_change admission_rate_changes%ROWTYPE;
BEGIN
  SELECT get_my_role() INTO v_caller_role;
  IF v_caller_role <> 'owner' THEN
    RAISE EXCEPTION 'Unauthorized: Only the owner can override an admission rate.';
  END IF;

  IF p_reason IS NULL OR trim(p_reason) = '' THEN
    RAISE EXCEPTION 'A reason is required to override an admission rate.';
  END IF;

  IF p_new_rate_naira <= 0 THEN
    RAISE EXCEPTION 'The new daily rate must be greater than zero.';
  END IF;

  SELECT * INTO v_visit
  FROM visits
  WHERE id = p_visit_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Visit not found.';
  END IF;

  IF v_visit.status <> 'admitted' THEN
    RAISE EXCEPTION 'Can only override the rate while the visit is admitted.';
  END IF;

  IF v_visit.admission_rate_naira IS NULL THEN
    RAISE EXCEPTION 'This visit has no frozen admission rate.';
  END IF;

  v_old_rate := v_visit.admission_rate_naira;

  UPDATE visits
  SET admission_rate_naira = p_new_rate_naira,
      updated_at = now()
  WHERE id = p_visit_id;

  INSERT INTO admission_rate_changes (
    visit_id, old_rate_naira, new_rate_naira, reason, changed_by, changed_at
  )
  VALUES (
    p_visit_id, v_old_rate, p_new_rate_naira, p_reason, auth.uid(), now()
  )
  RETURNING * INTO v_new_change;

  RETURN v_new_change;
END;
$$;

-- ---------------------------------------------------------------------------
-- 4. add_visit_charge: reject admission services (prevents double billing)
-- ---------------------------------------------------------------------------
DROP FUNCTION IF EXISTS add_visit_charge(UUID, UUID, INTEGER);

CREATE OR REPLACE FUNCTION add_visit_charge(
  p_visit_id UUID,
  p_service_id UUID,
  p_quantity INTEGER
)
RETURNS visit_charges
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_visit_status TEXT;
  v_caller_role user_role;
  v_service services%ROWTYPE;
  v_new_charge visit_charges%ROWTYPE;
BEGIN
  SELECT get_my_role() INTO v_caller_role;
  IF v_caller_role NOT IN ('nurse', 'doctor') THEN
    RAISE EXCEPTION 'Unauthorized: Only nurses and doctors can add visit charges.';
  END IF;

  SELECT status INTO v_visit_status
  FROM visits
  WHERE id = p_visit_id;

  IF v_visit_status = 'completed' OR v_visit_status = 'cancelled' THEN
    RAISE EXCEPTION 'Cannot add charges to a %s visit.', v_visit_status;
  END IF;

  SELECT * INTO v_service
  FROM services
  WHERE id = p_service_id AND is_active = true;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Service not found or inactive.';
  END IF;

  -- Admission services are billed per day at discharge, never as manual charges.
  IF v_service.is_admission_fee THEN
    RAISE EXCEPTION 'Admission services cannot be added as manual charges. Admission is billed per day at discharge.';
  END IF;

  INSERT INTO visit_charges (
    visit_id, service_id, quantity, unit_price_naira, added_by
  )
  VALUES (
    p_visit_id, p_service_id, p_quantity, v_service.unit_price_naira, auth.uid()
  )
  RETURNING * INTO v_new_charge;

  RETURN v_new_charge;
END;
$$;

-- ---------------------------------------------------------------------------
-- 5. complete_visit: unchanged core behavior, but reject 'admitted' visits
--    (they must be discharged via discharge_visit, which adds the admission
--    billing line). Preserves payment_status = 'unpaid' from 0015.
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
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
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

  IF v_visit.status = 'completed' OR v_visit.status = 'cancelled' OR v_visit.status = 'admitted' THEN
    RAISE EXCEPTION 'Visit is already %. An admitted visit must be discharged via discharge_visit.', v_visit.status;
  END IF;

  v_patient_id := v_visit.patient_id;

  -- Normalize double-encoded JSON string -> real jsonb array.
  v_prescriptions := CASE
    WHEN jsonb_typeof(p_prescriptions) = 'array' THEN p_prescriptions
    WHEN jsonb_typeof(p_prescriptions) = 'string' THEN p_prescriptions::text::jsonb
    ELSE '[]'::jsonb
  END;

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

    -- Lines: prescribed drugs (snapshot current catalog unit price).
    IF jsonb_typeof(v_prescriptions) = 'array' THEN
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
    END IF;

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

  -- Insert Prescriptions (idempotent: skip exact duplicates).
  IF jsonb_typeof(v_prescriptions) = 'array' THEN
    FOR item IN SELECT * FROM jsonb_array_elements(v_prescriptions) LOOP
      IF NOT EXISTS (
        SELECT 1 FROM prescription_items
        WHERE visit_id = p_visit_id
          AND drug_id = (item->>'drug_id')::UUID
          AND dose = item->>'dose'
          AND frequency = item->>'frequency'
          AND duration = COALESCE(item->>'duration', '')
          AND quantity = (item->>'quantity')::INTEGER
          AND instructions = item->>'instructions'
      ) THEN
        INSERT INTO prescription_items (visit_id, drug_id, dose, frequency, duration, quantity, instructions)
        VALUES (
          p_visit_id,
          (item->>'drug_id')::UUID,
          item->>'dose',
          item->>'frequency',
          item->>'duration',
          (item->>'quantity')::INTEGER,
          item->>'instructions'
        );
      END IF;
    END LOOP;
  END IF;

  -- Mark the visit as completed with payment_status = 'unpaid' (invoice not yet paid).
  UPDATE visits
  SET status = 'completed',
      completed_at = now(),
      updated_at = now(),
      payment_status = 'unpaid'
  WHERE id = p_visit_id;
END;
$$;

-- ---------------------------------------------------------------------------
-- 6. discharge_visit: adds exactly one admission invoice line (source
--    'admission') to the visit's existing invoice at discharge, then marks
--    the visit completed. Idempotent — discharging twice creates no duplicate
--    line.
-- ---------------------------------------------------------------------------
DROP FUNCTION IF EXISTS discharge_visit(UUID, UUID);

CREATE OR REPLACE FUNCTION discharge_visit(
  p_visit_id UUID,
  p_user_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_visit visits%ROWTYPE;
  v_caller_role user_role;
  v_existing_invoice invoices%ROWTYPE;
  v_admission_days INTEGER;
  v_admission_rate INTEGER;
  v_admission_total INTEGER;
  v_accommodation_name TEXT;
BEGIN
  v_caller_role := get_my_role();

  IF v_caller_role NOT IN ('doctor', 'owner') THEN
    RAISE EXCEPTION 'Unauthorized: only doctor or owner can discharge a visit.';
  END IF;

  SELECT * INTO v_visit
  FROM visits
  WHERE id = p_visit_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Visit not found.';
  END IF;

  IF v_visit.status <> 'admitted' THEN
    RAISE EXCEPTION 'Visit must be admitted before discharge (current status: %).', v_visit.status;
  END IF;

  -- Admission billing: add exactly one admission line to the existing invoice.
  v_admission_days := billable_days(v_visit.admitted_at, now(), v_visit.admission_day_rule);
  v_admission_rate := v_visit.admission_rate_naira;
  v_admission_total := v_admission_days * v_admission_rate;

  SELECT * INTO v_existing_invoice
  FROM invoices
  WHERE visit_id = p_visit_id;

  IF NOT EXISTS (
    SELECT 1
    FROM invoice_items
    WHERE invoice_id = v_existing_invoice.id
      AND source = 'admission'
  ) THEN
    SELECT s.name INTO v_accommodation_name
    FROM services s
    WHERE s.id = v_visit.admission_service_id;

    INSERT INTO invoice_items (
      invoice_id, description, quantity, unit_price_naira,
      line_total_naira, source
    )
    VALUES (
      v_existing_invoice.id,
      'Admission - ' || COALESCE(v_accommodation_name, 'Accommodation') || ', ' || v_admission_days || ' days',
      v_admission_days,
      v_admission_rate,
      v_admission_total,
      'admission'
    );

    PERFORM recompute_invoice_totals(v_existing_invoice.id);
  END IF;

  UPDATE visits
  SET status = 'completed',
      discharged_at = now(),
      updated_at = now(),
      billable_days = v_admission_days,
      admission_charge_naira = v_admission_total
  WHERE id = p_visit_id;
END;
$$;

-- ---------------------------------------------------------------------------
-- 7. Extend admit_visit to set admission fields (accommodation service,
--    frozen daily rate, day-count rule) at admission time.
-- ---------------------------------------------------------------------------
DROP FUNCTION IF EXISTS admit_visit(uuid, text, uuid, uuid);

CREATE OR REPLACE FUNCTION admit_visit(
  p_visit_id UUID,
  p_ward TEXT,
  p_user_id UUID,
  p_admission_service_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_status visit_status;
  v_caller_role user_role;
  v_service services%ROWTYPE;
  v_rule day_count_rule;
BEGIN
  v_caller_role := get_my_role();
  IF v_caller_role NOT IN ('doctor', 'owner') THEN
    RAISE EXCEPTION 'Unauthorized: only doctor or owner can admit a visit';
  END IF;

  SELECT status INTO v_status
  FROM visits
  WHERE id = p_visit_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Visit not found';
  END IF;

  IF v_status <> 'completed' THEN
    RAISE EXCEPTION 'Visit must be completed before admission (current status: %).', v_status;
  END IF;

  IF v_status = 'admitted' THEN
    RAISE EXCEPTION 'Visit is already admitted.';
  END IF;

  SELECT * INTO v_service
  FROM services
  WHERE id = p_admission_service_id AND is_active = true AND is_admission_fee = true;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Admission service not found or inactive.';
  END IF;

  SELECT day_count_rule INTO v_rule
  FROM hospital_settings
  LIMIT 1;

  UPDATE visits
  SET status = 'admitted',
      admitted_at = now(),
      ward = p_ward,
      admission_service_id = p_admission_service_id,
      admission_rate_naira = v_service.unit_price_naira,
      admission_day_rule = v_rule,
      updated_at = now()
  WHERE id = p_visit_id;
END;
$$;

NOTIFY pgrst, 'reload schema';
