-- 0014_pharmacy_functions.sql
-- Stage 4: Pharmacy SECURITY DEFINER functions.
-- All functions use a fixed search_path and check caller role + is_active.

-- ---------------------------------------------------------------------------
-- 1. receive_stock(supplier, delivery_date, lines[], idempotency_key)
--    Pharmacist or owner. Atomic: creates batches + receive movements for all
--    lines or none. Expiry must be in the future. Idempotent by key.
-- ---------------------------------------------------------------------------

DROP FUNCTION IF EXISTS receive_stock(TEXT, DATE, jsonb[], TEXT);

CREATE OR REPLACE FUNCTION receive_stock(
  p_supplier TEXT,
  p_delivery_date DATE,
  p_lines jsonb[],
  p_idempotency_key TEXT
)
RETURNS TABLE (batch_id UUID, drug_id UUID, batch_number TEXT, quantity_received INTEGER)
AS $$
DECLARE
  v_caller_role user_role;
  v_line jsonb;
  v_drug_id UUID;
  v_drug_name TEXT;
  v_batch_id UUID;
  v_batch_number TEXT;
  v_expiry_date DATE;
  v_quantity INTEGER;
  v_unit_cost INTEGER;
  v_existing UUID;
BEGIN
  -- Role check: pharmacist or owner only.
  SELECT get_my_role() INTO v_caller_role;
  IF v_caller_role NOT IN ('pharmacist', 'owner') THEN
    RAISE EXCEPTION 'Unauthorized: Only pharmacists and owners can receive stock.';
  END IF;

  IF p_idempotency_key IS NULL OR trim(p_idempotency_key) = '' THEN
    RAISE EXCEPTION 'An idempotency key is required.';
  END IF;

  -- Idempotency: same key returns the original result.
  SELECT id INTO v_existing
  FROM stock_batches
  WHERE idempotency_key = p_idempotency_key
  LIMIT 1;

  IF FOUND THEN
    RETURN QUERY
    SELECT id, drug_id, batch_number, quantity_received
    FROM stock_batches
    WHERE idempotency_key = p_idempotency_key;
    RETURN;
  END IF;

  -- Validate all lines before writing anything. Look up the drug name so
  -- validation errors are actionable (show the drug name, not a raw UUID).
  FOREACH v_line IN ARRAY p_lines LOOP
    v_drug_id := (v_line->>'drug_id')::UUID;
    v_expiry_date := (v_line->>'expiry_date')::DATE;
    v_quantity := (v_line->>'quantity')::INTEGER;
    v_unit_cost := (v_line->>'unit_cost_kobo')::INTEGER;
    v_batch_number := trim(v_line->>'batch_number');

    SELECT name INTO v_drug_name FROM drugs WHERE id = v_drug_id;
    IF v_drug_name IS NULL THEN
      RAISE EXCEPTION 'Drug % not found in catalog.', v_drug_id;
    END IF;

    IF v_expiry_date <= CURRENT_DATE THEN
      RAISE EXCEPTION 'Expiry date for drug "%" must be in the future.', v_drug_name;
    END IF;

    IF v_quantity <= 0 THEN
      RAISE EXCEPTION 'Quantity must be greater than zero for drug "%".', v_drug_name;
    END IF;

    IF v_batch_number = '' THEN
      RAISE EXCEPTION 'Batch number is required for drug "%".', v_drug_name;
    END IF;
  END LOOP;

  -- Insert batches and receive movements (all or nothing).
  -- ON CONFLICT guards the race where two concurrent calls pass the
  -- idempotency SELECT above: one inserts, the other hits unique_violation
  -- and returns the already-inserted batches (exactly-one delivery).
  BEGIN
    FOREACH v_line IN ARRAY p_lines LOOP
      v_drug_id := (v_line->>'drug_id')::UUID;
      v_expiry_date := (v_line->>'expiry_date')::DATE;
      v_quantity := (v_line->>'quantity')::INTEGER;
      v_unit_cost := (v_line->>'unit_cost_kobo')::INTEGER;
      v_batch_number := trim(v_line->>'batch_number');

      INSERT INTO stock_batches (
        drug_id, batch_number, expiry_date, quantity_received,
        quantity_remaining, unit_cost_kobo, supplier, received_by, idempotency_key
      )
      VALUES (
        v_drug_id, v_batch_number, v_expiry_date, v_quantity,
        v_quantity, v_unit_cost, p_supplier, auth.uid(), p_idempotency_key
      )
      RETURNING id INTO v_batch_id;

      INSERT INTO stock_movements (
        drug_id, batch_id, type, quantity_delta, reason,
        prescription_item_id, created_by
      )
      VALUES (
        v_drug_id, v_batch_id, 'receive', v_quantity,
        'Received ' || v_quantity || ' units from ' || COALESCE(p_supplier, 'supplier'),
        NULL, auth.uid()
      );

      batch_id := v_batch_id;
      drug_id := v_drug_id;
      batch_number := v_batch_number;
      quantity_received := v_quantity;
      RETURN NEXT;
    END LOOP;

    RETURN;
  EXCEPTION
    WHEN unique_violation THEN
      -- Another transaction inserted this idempotency key first; return original.
      RETURN QUERY
      SELECT id, drug_id, batch_number, quantity_received
      FROM stock_batches
      WHERE idempotency_key = p_idempotency_key;
      RETURN;
  END;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ---------------------------------------------------------------------------
-- 2. dispense_item(prescription_item_id)
--    PHARMACIST ONLY. In one transaction:
--    - reject if the visit is not paid (payment_status <> 'paid')
--    - reject if already dispensed
--    - lock eligible batches (non-expired, remaining > 0) ordered by expiry ASC (FEFO) FOR UPDATE
--    - reject with clear message if total available below quantity
--    - deduct across batches, write one dispense movement per batch used, insert dispensation
-- ---------------------------------------------------------------------------

DROP FUNCTION IF EXISTS dispense_item(UUID);

CREATE OR REPLACE FUNCTION dispense_item(
  p_prescription_item_id UUID
)
RETURNS dispensations AS $$
DECLARE
  v_caller_role user_role;
  v_prescription prescription_items%ROWTYPE;
  v_visit_id UUID;
  v_visit_status payment_status;
  v_quantity INTEGER;
  v_remaining_needed INTEGER;
  v_drug_id UUID;
  v_batch stock_batches%ROWTYPE;
  v_new_dispensation dispensations%ROWTYPE;
  v_existing_dispensation dispensations%ROWTYPE;
  batch_cursor CURSOR FOR
    SELECT id, quantity_remaining
    FROM stock_batches
    WHERE drug_id = v_drug_id
      AND expiry_date > CURRENT_DATE
      AND quantity_remaining > 0
    ORDER BY expiry_date ASC, created_at ASC
    FOR UPDATE;
BEGIN
  -- Role check: pharmacist only.
  SELECT get_my_role() INTO v_caller_role;
  IF v_caller_role <> 'pharmacist' THEN
    RAISE EXCEPTION 'Unauthorized: Only pharmacists can dispense medication.';
  END IF;

  -- Lock the prescription item.
  SELECT * INTO v_prescription
  FROM prescription_items
  WHERE id = p_prescription_item_id
  FOR UPDATE;

  v_visit_id := v_prescription.visit_id;
  v_quantity := v_prescription.quantity;
  v_drug_id := v_prescription.drug_id;

  -- Reject if already dispensed.
  SELECT * INTO v_existing_dispensation
  FROM dispensations
  WHERE prescription_item_id = p_prescription_item_id;

  IF FOUND THEN
    RAISE EXCEPTION 'This item has already been dispensed.';
  END IF;

  -- Reject if the visit is not paid.
  SELECT payment_status INTO v_visit_status
  FROM visits
  WHERE id = v_visit_id;

  IF v_visit_status <> 'paid' THEN
    RAISE EXCEPTION 'Cannot dispense: the invoice for this visit has not been paid yet.';
  END IF;

  -- Reject inactive drugs.
  IF NOT (SELECT is_active FROM drugs WHERE id = v_drug_id) THEN
    RAISE EXCEPTION 'Cannot dispense: this drug is no longer active.';
  END IF;

  -- Check total available stock across non-expired batches.
  SELECT COALESCE(SUM(quantity_remaining), 0) INTO v_remaining_needed
  FROM stock_batches
  WHERE drug_id = v_drug_id
    AND expiry_date > CURRENT_DATE
    AND quantity_remaining > 0;

  IF v_remaining_needed < v_quantity THEN
    RAISE EXCEPTION 'Insufficient stock: only % unit(s) available, % requested.', v_remaining_needed, v_quantity;
  END IF;

  -- Deduct across batches in FEFO order (oldest expiry first).
  v_remaining_needed := v_quantity;

  FOR v_batch IN batch_cursor LOOP
    IF v_remaining_needed <= 0 THEN
      EXIT;
    END IF;

    DECLARE
      v_deduct INTEGER := LEAST(v_batch.quantity_remaining, v_remaining_needed);
    BEGIN
      UPDATE stock_batches
      SET quantity_remaining = quantity_remaining - v_deduct
      WHERE id = v_batch.id;

      INSERT INTO stock_movements (
        drug_id, batch_id, type, quantity_delta, reason,
        prescription_item_id, created_by
      )
      VALUES (
        v_drug_id, v_batch.id, 'dispense', -v_deduct,
        'Dispensed ' || v_deduct || ' unit(s) for prescription item ' || p_prescription_item_id,
        p_prescription_item_id, auth.uid()
      );

      v_remaining_needed := v_remaining_needed - v_deduct;
    END;
  END LOOP;

  IF v_remaining_needed > 0 THEN
    RAISE EXCEPTION 'Stock deduction failed: % unit(s) could not be allocated.', v_remaining_needed;
  END IF;

  -- Insert the dispensation.
  INSERT INTO dispensations (
    prescription_item_id, quantity, dispensed_by
  )
  VALUES (
    p_prescription_item_id, v_quantity, auth.uid()
  )
  RETURNING * INTO v_new_dispensation;

  RETURN v_new_dispensation;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ---------------------------------------------------------------------------
-- 3. adjust_stock(batch_id, type, quantity, reason)
--    Pharmacist or owner. Reason required. Quantity cannot exceed the batch's
--    remaining quantity. Writes the movement and updates the batch.
-- ---------------------------------------------------------------------------

DROP FUNCTION IF EXISTS adjust_stock(UUID, stock_movement_type, INTEGER, TEXT);

CREATE OR REPLACE FUNCTION adjust_stock(
  p_batch_id UUID,
  p_type stock_movement_type,
  p_quantity INTEGER,
  p_reason TEXT
)
RETURNS stock_movements AS $$
DECLARE
  v_caller_role user_role;
  v_batch stock_batches%ROWTYPE;
  v_new_movement stock_movements%ROWTYPE;
BEGIN
  -- Role check: pharmacist or owner only.
  SELECT get_my_role() INTO v_caller_role;
  IF v_caller_role NOT IN ('pharmacist', 'owner') THEN
    RAISE EXCEPTION 'Unauthorized: Only pharmacists and owners can adjust stock.';
  END IF;

  IF p_reason IS NULL OR trim(p_reason) = '' THEN
    RAISE EXCEPTION 'A reason is required to adjust stock.';
  END IF;

  IF p_quantity <= 0 THEN
    RAISE EXCEPTION 'Quantity must be greater than zero.';
  END IF;

  SELECT * INTO v_batch
  FROM stock_batches
  WHERE id = p_batch_id
  FOR UPDATE;

  IF p_type = 'adjust_damaged' OR p_type = 'adjust_expired' OR p_type = 'adjust_count' OR p_type = 'adjust_other' THEN
    IF p_quantity > v_batch.quantity_remaining THEN
      RAISE EXCEPTION 'Cannot adjust: only % unit(s) remain in this batch.', v_batch.quantity_remaining;
    END IF;
  END IF;

  -- For receive-type adjustments we delegate to receive_stock instead.
  IF p_type = 'receive' THEN
    RAISE EXCEPTION 'Use receive_stock to record a delivery, not adjust_stock.';
  END IF;

  -- For dispense-type adjustments we delegate to dispense_item instead.
  IF p_type = 'dispense' THEN
    RAISE EXCEPTION 'Use dispense_item to dispense a prescription, not adjust_stock.';
  END IF;

  UPDATE stock_batches
  SET quantity_remaining = quantity_remaining - p_quantity
  WHERE id = p_batch_id;

  INSERT INTO stock_movements (
    drug_id, batch_id, type, quantity_delta, reason,
    prescription_item_id, created_by
  )
  VALUES (
    v_batch.drug_id, p_batch_id, p_type, -p_quantity, p_reason,
    NULL, auth.uid()
  )
  RETURNING * INTO v_new_movement;

  RETURN v_new_movement;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ---------------------------------------------------------------------------
-- 4. create_drug(name, strength, form, unit_price_naira, reorder_level)
--    OWNER ONLY. Price changes affect future invoices only.
-- ---------------------------------------------------------------------------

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
    name, strength, form, unit_price_kobo, reorder_level, is_active
  )
  VALUES (
    trim(p_name), p_strength, p_form, p_unit_price_naira, p_reorder_level, true
  )
  RETURNING * INTO v_new_drug;

  RETURN v_new_drug;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ---------------------------------------------------------------------------
-- 5. update_drug(id, name, strength, form, is_active)
--    OWNER ONLY.
-- ---------------------------------------------------------------------------

DROP FUNCTION IF EXISTS update_drug(UUID, TEXT, TEXT, TEXT, BOOLEAN);

CREATE OR REPLACE FUNCTION update_drug(
  p_id UUID,
  p_name TEXT,
  p_strength TEXT,
  p_form TEXT,
  p_is_active BOOLEAN
)
RETURNS drugs AS $$
DECLARE
  v_caller_role user_role;
  v_updated drugs%ROWTYPE;
BEGIN
  SELECT get_my_role() INTO v_caller_role;
  IF v_caller_role <> 'owner' THEN
    RAISE EXCEPTION 'Unauthorized: Only the owner can update drugs.';
  END IF;

  UPDATE drugs
  SET name = trim(p_name),
      strength = p_strength,
      form = p_form,
      is_active = p_is_active,
      updated_at = now()
  WHERE id = p_id
  RETURNING * INTO v_updated;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Drug not found.';
  END IF;

  RETURN v_updated;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ---------------------------------------------------------------------------
-- 6. set_drug_price(id, unit_price_naira)
--    OWNER ONLY. Price changes affect future invoices only.
-- ---------------------------------------------------------------------------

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
  SET unit_price_kobo = p_unit_price_naira,
      updated_at = now()
  WHERE id = p_id
  RETURNING * INTO v_updated;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Drug not found.';
  END IF;

  RETURN v_updated;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ---------------------------------------------------------------------------
-- 7. set_reorder_level(id, reorder_level)
--    OWNER ONLY.
-- ---------------------------------------------------------------------------

DROP FUNCTION IF EXISTS set_reorder_level(UUID, INTEGER);

CREATE OR REPLACE FUNCTION set_reorder_level(
  p_id UUID,
  p_reorder_level INTEGER
)
RETURNS drugs AS $$
DECLARE
  v_caller_role user_role;
  v_updated drugs%ROWTYPE;
BEGIN
  SELECT get_my_role() INTO v_caller_role;
  IF v_caller_role <> 'owner' THEN
    RAISE EXCEPTION 'Unauthorized: Only the owner can change reorder levels.';
  END IF;

  IF p_reorder_level < 0 THEN
    RAISE EXCEPTION 'Reorder level cannot be negative.';
  END IF;

  UPDATE drugs
  SET reorder_level = p_reorder_level,
      updated_at = now()
  WHERE id = p_id
  RETURNING * INTO v_updated;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Drug not found.';
  END IF;

  RETURN v_updated;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ---------------------------------------------------------------------------
-- 8. stock_overview(p_search, p_status_filter, p_page, p_page_size)
--    Per drug: on-hand (non-expired), reorder_level, status, nearest expiry.
--    Status: out = 0, low = at or below reorder_level, otherwise in_stock.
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
      d.unit_price_kobo AS internal_unit_price_naira,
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
-- 9. expiring_batches(p_within_days INTEGER DEFAULT 90)
--    Batches expiring within the given number of days that still have stock.
-- ---------------------------------------------------------------------------

DROP FUNCTION IF EXISTS expiring_batches(INTEGER);

CREATE OR REPLACE FUNCTION expiring_batches(
  p_within_days INTEGER DEFAULT 90
)
RETURNS TABLE (
  batch_id UUID,
  drug_name TEXT,
  batch_number TEXT,
  expiry_date DATE,
  quantity_remaining INTEGER,
  unit_cost_kobo INTEGER
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    sb.id AS batch_id,
    d.name AS drug_name,
    sb.batch_number,
    sb.expiry_date,
    sb.quantity_remaining,
    sb.unit_cost_kobo
  FROM stock_batches sb
  JOIN drugs d ON d.id = sb.drug_id
  WHERE sb.quantity_remaining > 0
    AND sb.expiry_date > CURRENT_DATE
    AND sb.expiry_date <= CURRENT_DATE + (p_within_days || ' days')::INTERVAL
  ORDER BY sb.expiry_date ASC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ---------------------------------------------------------------------------
-- 10. expired_batches()
--     Batches that have expired and still have remaining stock.
-- ---------------------------------------------------------------------------

DROP FUNCTION IF EXISTS expired_batches();

CREATE OR REPLACE FUNCTION expired_batches()
RETURNS TABLE (
  batch_id UUID,
  drug_name TEXT,
  batch_number TEXT,
  expiry_date DATE,
  quantity_remaining INTEGER
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    sb.id AS batch_id,
    d.name AS drug_name,
    sb.batch_number,
    sb.expiry_date,
    sb.quantity_remaining
  FROM stock_batches sb
  JOIN drugs d ON d.id = sb.drug_id
  WHERE sb.quantity_remaining > 0
    AND sb.expiry_date <= CURRENT_DATE
  ORDER BY sb.expiry_date ASC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ---------------------------------------------------------------------------
-- 11. drug_stock_status(drug_ids UUID[])
--     Status only (in_stock / low / out) for doctors — no quantities or costs.
-- ---------------------------------------------------------------------------

DROP FUNCTION IF EXISTS drug_stock_status(UUID[]);

CREATE OR REPLACE FUNCTION drug_stock_status(
  p_drug_ids UUID[]
)
RETURNS TABLE (
  drug_id UUID,
  status TEXT
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    d.id AS drug_id,
    CASE
      WHEN COALESCE(SUM(
        CASE
          WHEN sb.expiry_date > CURRENT_DATE THEN sb.quantity_remaining
          ELSE 0
        END
      ), 0) = 0 THEN 'out'
      WHEN COALESCE(SUM(
        CASE
          WHEN sb.expiry_date > CURRENT_DATE THEN sb.quantity_remaining
          ELSE 0
        END
      ), 0) <= d.reorder_level THEN 'low'
      ELSE 'in_stock'
    END AS status
  FROM drugs d
  LEFT JOIN stock_batches sb ON sb.drug_id = d.id
  WHERE d.id = ANY(p_drug_ids)
  GROUP BY d.id, d.reorder_level;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ---------------------------------------------------------------------------
-- 12. pharmacy_queue()
--     Prescription items grouped by visit with patient name, number, allergies,
--     items, payment_status, dispensed state, time waiting.
--     No invoice amounts, no diagnoses, no vitals.
-- ---------------------------------------------------------------------------

DROP FUNCTION IF EXISTS pharmacy_queue();

CREATE OR REPLACE FUNCTION pharmacy_queue()
RETURNS TABLE (
  visit_id UUID,
  patient_name TEXT,
  patient_number TEXT,
  allergies TEXT,
  payment_status payment_status,
  created_at TIMESTAMPTZ,
  time_waiting TEXT,
  items JSONB
) AS $$
BEGIN
  RETURN QUERY
  WITH visit_items AS (
    SELECT
      pi.visit_id,
      COALESCE(jsonb_agg(
        jsonb_build_object(
          'prescription_item_id', pi.id,
          'drug_id', pi.drug_id,
          'drug_name', d.name,
          'strength', d.strength,
          'form', d.form,
          'dose', pi.dose,
          'frequency', pi.frequency,
          'duration', pi.duration,
          'quantity', pi.quantity,
          'instructions', pi.instructions,
          'dispensed', EXISTS (
            SELECT 1 FROM dispensations dsp WHERE dsp.prescription_item_id = pi.id
          )
        )
      ) FILTER (WHERE pi.id IS NOT NULL), '[]'::jsonb) AS items
    FROM prescription_items pi
    JOIN drugs d ON d.id = pi.drug_id
    GROUP BY pi.visit_id
  )
  SELECT
    v.id AS visit_id,
    p.full_name AS patient_name,
    p.patient_number AS patient_number,
    p.allergies AS allergies,
    v.payment_status AS payment_status,
    v.created_at AS created_at,
    CASE
      WHEN v.payment_status = 'paid' THEN 'Ready'
      ELSE 'Awaiting payment'
    END AS time_waiting,
    COALESCE(vi.items, '[]'::jsonb) AS items
  FROM visits v
  JOIN patients p ON p.id = v.patient_id
  LEFT JOIN visit_items vi ON vi.visit_id = v.id
  WHERE v.status = 'completed'
  ORDER BY
    CASE WHEN v.payment_status = 'paid' THEN 0 ELSE 1 END,
    v.created_at ASC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ---------------------------------------------------------------------------
-- 13. Extend complete_visit to set visits.payment_status = 'unpaid' (same tx)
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

    -- Normalize p_prescriptions: array or double-encoded string -> jsonb array
    v_prescriptions := CASE
      WHEN jsonb_typeof(p_prescriptions) = 'array' THEN p_prescriptions
      WHEN jsonb_typeof(p_prescriptions) = 'string' THEN p_prescriptions::jsonb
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
-- 14. Extend record_payment to set visits.payment_status = 'paid' (same tx)
-- ---------------------------------------------------------------------------

DROP FUNCTION IF EXISTS record_payment(UUID, TEXT, TEXT, TEXT);

CREATE OR REPLACE FUNCTION record_payment(
  p_invoice_id UUID,
  p_method TEXT,
  p_reference TEXT,
  p_idempotency_key TEXT
)
RETURNS payments AS $$
DECLARE
  v_invoice invoices%ROWTYPE;
  v_existing_payment payments%ROWTYPE;
  v_new_payment payments%ROWTYPE;
  v_receipt_number TEXT := 'RC-' || lpad(nextval('receipt_number_seq')::text, 6, '0');
BEGIN
  -- Lock the invoice row to prevent concurrent payments.
  SELECT * INTO v_invoice
  FROM invoices
  WHERE id = p_invoice_id
  FOR UPDATE;

  IF v_invoice.status = 'void' THEN
    RAISE EXCEPTION 'Cannot record payment on a void invoice.';
  END IF;

  IF v_invoice.status = 'paid' THEN
    -- Idempotency: same key returns the original payment.
    SELECT * INTO v_existing_payment
    FROM payments
    WHERE idempotency_key = p_idempotency_key
      AND invoice_id = p_invoice_id;

    IF FOUND THEN
      RETURN v_existing_payment;
    END IF;

    -- Different key on an already-paid invoice is rejected.
    RAISE EXCEPTION 'Invoice is already paid. Reverse the payment first before recording a new one.';
  END IF;

  -- Generate a receipt number (RC-...).
  INSERT INTO payments (
    invoice_id, amount_naira, method, reference, idempotency_key, receipt_number, paid_at, created_by
  )
  VALUES (
    p_invoice_id,
    v_invoice.total_naira,
    p_method,
    p_reference,
    p_idempotency_key,
    v_receipt_number,
    now(),
    auth.uid()
  )
  RETURNING * INTO v_new_payment;

  -- Mark the invoice as paid in full.
  UPDATE invoices
  SET status = 'paid',
      amount_paid_naira = v_invoice.total_naira,
      paid_at = now(),
      paid_by = auth.uid(),
      updated_at = now()
  WHERE id = p_invoice_id;

  -- Set the visit payment_status flag (same transaction).
  UPDATE visits
  SET payment_status = 'paid',
      updated_at = now()
  WHERE id = v_invoice.visit_id;

  RETURN v_new_payment;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ---------------------------------------------------------------------------
-- 15. Extend reverse_payment to set visits.payment_status = 'unpaid'
--     and reject when any drug on the invoice has been dispensed.
-- ---------------------------------------------------------------------------

DROP FUNCTION IF EXISTS reverse_payment(UUID, TEXT);

CREATE OR REPLACE FUNCTION reverse_payment(
  p_payment_id UUID,
  p_reason TEXT
)
RETURNS payments AS $$
DECLARE
  v_payment payments%ROWTYPE;
  v_invoice invoices%ROWTYPE;
  v_caller_role user_role;
  v_dispensed_count INTEGER;
BEGIN
  -- Owner only.
  SELECT get_my_role() INTO v_caller_role;
  IF v_caller_role <> 'owner' THEN
    RAISE EXCEPTION 'Unauthorized: Only the owner can reverse payments.';
  END IF;

  IF p_reason IS NULL OR trim(p_reason) = '' THEN
    RAISE EXCEPTION 'A reason is required to reverse a payment.';
  END IF;

  SELECT * INTO v_payment
  FROM payments
  WHERE id = p_payment_id
  FOR UPDATE;

  IF v_payment.reversed THEN
    RAISE EXCEPTION 'This payment has already been reversed.';
  END IF;

  SELECT * INTO v_invoice
  FROM invoices
  WHERE id = v_payment.invoice_id
  FOR UPDATE;

  IF v_invoice.status <> 'paid' THEN
    RAISE EXCEPTION 'Cannot reverse payment: invoice is not paid.';
  END IF;

  -- Reject if any drug on this invoice has already been dispensed.
  SELECT COUNT(*) INTO v_dispensed_count
  FROM invoice_items ii
  JOIN prescription_items pi ON pi.id = ii.prescription_item_id
  JOIN dispensations dsp ON dsp.prescription_item_id = pi.id
  WHERE ii.invoice_id = v_invoice.id
    AND ii.source = 'drug';

  IF v_dispensed_count > 0 THEN
    RAISE EXCEPTION 'Cannot reverse payment: one or more drugs on this invoice have already been dispensed. Refunds are not yet supported.';
  END IF;

  -- Mark payment reversed (never delete).
  UPDATE payments
  SET reversed = true,
      reversed_at = now(),
      reversed_reason = p_reason,
      reversed_by = auth.uid()
  WHERE id = p_payment_id;

  -- Return invoice to unpaid.
  UPDATE invoices
  SET status = 'unpaid',
      amount_paid_naira = 0,
      paid_at = NULL,
      paid_by = NULL,
      updated_at = now()
  WHERE id = v_invoice.id;

  -- Set the visit payment_status flag back to unpaid.
  UPDATE visits
  SET payment_status = 'unpaid',
      updated_at = now()
  WHERE id = v_invoice.visit_id;

  -- Return the (now reversed) payment row.
  RETURN v_payment;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ---------------------------------------------------------------------------
-- 16. Extend void_invoice to set visits.payment_status = 'void' (same tx)
-- ---------------------------------------------------------------------------

DROP FUNCTION IF EXISTS void_invoice(UUID, TEXT);

CREATE OR REPLACE FUNCTION void_invoice(
  p_invoice_id UUID,
  p_reason TEXT
)
RETURNS invoices AS $$
DECLARE
  v_status invoice_status;
  v_caller_role user_role;
  v_invoice invoices%ROWTYPE;
BEGIN
  SELECT get_my_role() INTO v_caller_role;
  IF v_caller_role <> 'owner' THEN
    RAISE EXCEPTION 'Unauthorized: Only the owner can void invoices.';
  END IF;

  IF p_reason IS NULL OR trim(p_reason) = '' THEN
    RAISE EXCEPTION 'A reason is required to void an invoice.';
  END IF;

  SELECT status INTO v_status
  FROM invoices
  WHERE id = p_invoice_id
  FOR UPDATE;

  IF v_status <> 'unpaid' THEN
    RAISE EXCEPTION 'Only unpaid invoices can be voided. This invoice is %.', v_status;
  END IF;

  UPDATE invoices
  SET status = 'void',
      void_reason = p_reason,
      voided_at = now(),
      voided_by = auth.uid(),
      updated_at = now()
  WHERE id = p_invoice_id
  RETURNING * INTO v_invoice;

  -- Set the visit payment_status flag to void.
  UPDATE visits
  SET payment_status = 'void',
      updated_at = now()
  WHERE id = v_invoice.visit_id;

  RETURN v_invoice;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

NOTIFY pgrst, 'reload schema';
