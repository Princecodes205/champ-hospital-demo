-- Stage 4 database verification script.
-- Run this against the hosted Supabase project to confirm every new
-- table, function, RLS policy, and index exists.
-- Each check raises a NOTICE so you can see PASS/FAIL in the SQL editor.

DO $$
DECLARE
  v_count INTEGER;
  v_exists BOOLEAN;

BEGIN
  RAISE NOTICE '==== Stage 4 verification ====';

  -- Generic inline checker: run a boolean expression and notice the result.
  -- We repeat the pattern for each check since PL/pgSQL doesn't easily allow
  -- returning a value from an inline procedure call.

  -- Tables
  SELECT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'stock_batches'
  ) INTO v_exists;
  IF v_exists THEN RAISE NOTICE 'PASS: table stock_batches exists';
  ELSE RAISE NOTICE 'FAIL: table stock_batches missing'; END IF;

  SELECT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'stock_movements'
  ) INTO v_exists;
  IF v_exists THEN RAISE NOTICE 'PASS: table stock_movements exists';
  ELSE RAISE NOTICE 'FAIL: table stock_movements missing'; END IF;

  SELECT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'dispensations'
  ) INTO v_exists;
  IF v_exists THEN RAISE NOTICE 'PASS: table dispensations exists';
  ELSE RAISE NOTICE 'FAIL: table dispensations missing'; END IF;

  -- Columns
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'drugs' AND column_name = 'reorder_level'
  ) INTO v_exists;
  IF v_exists THEN RAISE NOTICE 'PASS: column drugs.reorder_level exists';
  ELSE RAISE NOTICE 'FAIL: column drugs.reorder_level missing'; END IF;

  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'visits' AND column_name = 'payment_status'
  ) INTO v_exists;
  IF v_exists THEN RAISE NOTICE 'PASS: column visits.payment_status exists';
  ELSE RAISE NOTICE 'FAIL: column visits.payment_status missing'; END IF;

  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'stock_batches' AND column_name = 'idempotency_key'
  ) INTO v_exists;
  IF v_exists THEN RAISE NOTICE 'PASS: column stock_batches.idempotency_key exists';
  ELSE RAISE NOTICE 'FAIL: column stock_batches.idempotency_key missing'; END IF;

  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'stock_batches' AND column_name = 'unit_cost_kobo'
  ) INTO v_exists;
  IF v_exists THEN RAISE NOTICE 'PASS: column stock_batches.unit_cost_kobo exists';
  ELSE RAISE NOTICE 'FAIL: column stock_batches.unit_cost_kobo missing'; END IF;

  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'dispensations' AND column_name = 'prescription_item_id'
  ) INTO v_exists;
  IF v_exists THEN RAISE NOTICE 'PASS: column dispensations.prescription_item_id exists';
  ELSE RAISE NOTICE 'FAIL: column dispensations.prescription_item_id missing'; END IF;

  -- Enums
  SELECT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'payment_status') INTO v_exists;
  IF v_exists THEN RAISE NOTICE 'PASS: enum payment_status exists';
  ELSE RAISE NOTICE 'FAIL: enum payment_status missing'; END IF;

  SELECT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'stock_movement_type') INTO v_exists;
  IF v_exists THEN RAISE NOTICE 'PASS: enum stock_movement_type exists';
  ELSE RAISE NOTICE 'FAIL: enum stock_movement_type missing'; END IF;

  SELECT EXISTS (
    SELECT 1 FROM pg_enum e
    JOIN pg_type t ON t.oid = e.enumtypid
    WHERE t.typname = 'user_role' AND e.enumlabel = 'pharmacist'
  ) INTO v_exists;
  IF v_exists THEN RAISE NOTICE 'PASS: user_role contains pharmacist';
  ELSE RAISE NOTICE 'FAIL: user_role missing pharmacist'; END IF;

  -- Functions
  SELECT EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname = 'receive_stock'
      AND p.proargtypes::text = '{text,date,jsonb[],text}'
  ) INTO v_exists;
  IF v_exists THEN RAISE NOTICE 'PASS: function receive_stock(text,date,jsonb[],text) exists';
  ELSE RAISE NOTICE 'FAIL: function receive_stock missing'; END IF;

  SELECT EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'dispense_item' AND p.proargtypes::text = '{uuid}'
  ) INTO v_exists;
  IF v_exists THEN RAISE NOTICE 'PASS: function dispense_item(uuid) exists';
  ELSE RAISE NOTICE 'FAIL: function dispense_item missing'; END IF;

  SELECT EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname = 'adjust_stock'
      AND p.proargtypes::text = '{uuid,stock_movement_type,integer,text}'
  ) INTO v_exists;
  IF v_exists THEN RAISE NOTICE 'PASS: function adjust_stock exists';
  ELSE RAISE NOTICE 'FAIL: function adjust_stock missing'; END IF;

  SELECT EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname = 'create_drug'
      AND p.proargtypes::text = '{text,text,text,integer,integer}'
  ) INTO v_exists;
  IF v_exists THEN RAISE NOTICE 'PASS: function create_drug exists';
  ELSE RAISE NOTICE 'FAIL: function create_drug missing'; END IF;

  SELECT EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'update_drug'
      AND p.proargtypes::text = '{uuid,text,text,text,boolean}'
  ) INTO v_exists;
  IF v_exists THEN RAISE NOTICE 'PASS: function update_drug exists';
  ELSE RAISE NOTICE 'FAIL: function update_drug missing'; END IF;

  SELECT EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'set_drug_price'
      AND p.proargtypes::text = '{uuid,integer}'
  ) INTO v_exists;
  IF v_exists THEN RAISE NOTICE 'PASS: function set_drug_price exists';
  ELSE RAISE NOTICE 'FAIL: function set_drug_price missing'; END IF;

  SELECT EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'set_reorder_level'
      AND p.proargtypes::text = '{uuid,integer}'
  ) INTO v_exists;
  IF v_exists THEN RAISE NOTICE 'PASS: function set_reorder_level exists';
  ELSE RAISE NOTICE 'FAIL: function set_reorder_level missing'; END IF;

  SELECT EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname = 'stock_overview'
      AND p.proargtypes::text = '{text,text,integer,integer}'
  ) INTO v_exists;
  IF v_exists THEN RAISE NOTICE 'PASS: function stock_overview exists';
  ELSE RAISE NOTICE 'FAIL: function stock_overview missing'; END IF;

  SELECT EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'expiring_batches'
      AND p.proargtypes::text = '{integer}'
  ) INTO v_exists;
  IF v_exists THEN RAISE NOTICE 'PASS: function expiring_batches exists';
  ELSE RAISE NOTICE 'FAIL: function expiring_batches missing'; END IF;

  SELECT EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'expired_batches' AND p.proargtypes::text = '{}'
  ) INTO v_exists;
  IF v_exists THEN RAISE NOTICE 'PASS: function expired_batches exists';
  ELSE RAISE NOTICE 'FAIL: function expired_batches missing'; END IF;

  SELECT EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'drug_stock_status'
      AND p.proargtypes::text = '{uuid[]}'
  ) INTO v_exists;
  IF v_exists THEN RAISE NOTICE 'PASS: function drug_stock_status exists';
  ELSE RAISE NOTICE 'FAIL: function drug_stock_status missing'; END IF;

  SELECT EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'pharmacy_queue' AND p.proargtypes::text = '{}'
  ) INTO v_exists;
  IF v_exists THEN RAISE NOTICE 'PASS: function pharmacy_queue exists';
  ELSE RAISE NOTICE 'FAIL: function pharmacy_queue missing'; END IF;

  -- RLS policies
  SELECT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'stock_batches'
      AND policyname = 'Pharmacist and owner can read stock batches'
  ) INTO v_exists;
  IF v_exists THEN RAISE NOTICE 'PASS: policy stock_batches read exists';
  ELSE RAISE NOTICE 'FAIL: policy stock_batches read missing'; END IF;

  SELECT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'stock_movements'
      AND policyname = 'Pharmacist and owner can read stock movements'
  ) INTO v_exists;
  IF v_exists THEN RAISE NOTICE 'PASS: policy stock_movements read exists';
  ELSE RAISE NOTICE 'FAIL: policy stock_movements read missing'; END IF;

  SELECT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'dispensations'
      AND policyname = 'Pharmacist and owner can read dispensations'
  ) INTO v_exists;
  IF v_exists THEN RAISE NOTICE 'PASS: policy dispensations read exists';
  ELSE RAISE NOTICE 'FAIL: policy dispensations read missing'; END IF;

  SELECT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'drugs'
      AND policyname = 'Anyone signed in can read active drugs'
  ) INTO v_exists;
  IF v_exists THEN RAISE NOTICE 'PASS: policy drugs read exists';
  ELSE RAISE NOTICE 'FAIL: policy drugs read missing'; END IF;

  SELECT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'visits'
      AND policyname = 'Staff and owner can read visits'
  ) INTO v_exists;
  IF v_exists THEN RAISE NOTICE 'PASS: policy visits read exists';
  ELSE RAISE NOTICE 'FAIL: policy visits read missing'; END IF;

  -- No DELETE policies on stock tables
  SELECT COUNT(*) INTO v_count
  FROM pg_policies
  WHERE schemaname = 'public'
    AND tablename IN ('stock_batches', 'stock_movements', 'dispensations')
    AND cmd = 'DELETE';
  IF v_count = 0 THEN
    RAISE NOTICE 'PASS: no DELETE policies on stock tables';
  ELSE
    RAISE NOTICE 'FAIL: % DELETE policy/ies found on stock tables', v_count;
  END IF;

  -- Indexes
  SELECT EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE schemaname = 'public' AND indexname = 'idx_stock_batches_drug_expiry'
  ) INTO v_exists;
  IF v_exists THEN RAISE NOTICE 'PASS: index idx_stock_batches_drug_expiry exists';
  ELSE RAISE NOTICE 'FAIL: index idx_stock_batches_drug_expiry missing'; END IF;

  SELECT EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE schemaname = 'public' AND indexname = 'idx_stock_movements_drug_created'
  ) INTO v_exists;
  IF v_exists THEN RAISE NOTICE 'PASS: index idx_stock_movements_drug_created exists';
  ELSE RAISE NOTICE 'FAIL: index idx_stock_movements_drug_created missing'; END IF;

  SELECT EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE schemaname = 'public' AND indexname = 'idx_dispensations_dispensed_at'
  ) INTO v_exists;
  IF v_exists THEN RAISE NOTICE 'PASS: index idx_dispensations_dispensed_at exists';
  ELSE RAISE NOTICE 'FAIL: index idx_dispensations_dispensed_at missing'; END IF;

  SELECT EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE schemaname = 'public' AND indexname = 'idx_drugs_name_trgm'
  ) INTO v_exists;
  IF v_exists THEN RAISE NOTICE 'PASS: index idx_drugs_name_trgm exists';
  ELSE RAISE NOTICE 'FAIL: index idx_drugs_name_trgm missing'; END IF;

  SELECT EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE schemaname = 'public' AND indexname = 'idx_visits_payment_status'
  ) INTO v_exists;
  IF v_exists THEN RAISE NOTICE 'PASS: index idx_visits_payment_status exists';
  ELSE RAISE NOTICE 'FAIL: index idx_visits_payment_status missing'; END IF;

  RAISE NOTICE '==== Stage 4 verification complete ====';
END;
$$;
