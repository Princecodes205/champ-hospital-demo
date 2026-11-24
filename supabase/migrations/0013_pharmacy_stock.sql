-- 0013_pharmacy_stock.sql
-- Stage 4: Pharmacy and stock management.
-- Adds stock_batches, stock_movements, dispensations tables; extends drugs and visits;
-- adds pharmacy functions, RLS policies, and indexes.

-- 1. Extend drugs with reorder_level
ALTER TABLE drugs
  ADD COLUMN IF NOT EXISTS reorder_level INTEGER NOT NULL DEFAULT 10;

-- 2. Extend visits with payment_status flag (unpaid / paid / void)
-- Kept in sync inside complete_visit, record_payment, reverse_payment, void_invoice.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'payment_status') THEN
    CREATE TYPE payment_status AS ENUM ('unpaid', 'paid', 'void');
  END IF;
END $$;

ALTER TABLE visits
  ADD COLUMN IF NOT EXISTS payment_status payment_status NOT NULL DEFAULT 'unpaid';

-- 3. stock_batches
CREATE TABLE IF NOT EXISTS stock_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  drug_id UUID NOT NULL REFERENCES drugs(id) ON DELETE RESTRICT,
  batch_number TEXT NOT NULL,
  expiry_date DATE NOT NULL,
  quantity_received INTEGER NOT NULL CHECK (quantity_received > 0),
  quantity_remaining INTEGER NOT NULL CHECK (quantity_remaining >= 0 AND quantity_remaining <= quantity_received),
  unit_cost_kobo INTEGER NOT NULL CHECK (unit_cost_kobo >= 0),
  supplier TEXT,
  received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  received_by UUID REFERENCES auth.users(id),
  idempotency_key TEXT UNIQUE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. stock movement type enum
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'stock_movement_type') THEN
    CREATE TYPE stock_movement_type AS ENUM (
      'receive',
      'dispense',
      'adjust_damaged',
      'adjust_expired',
      'adjust_count',
      'adjust_other'
    );
  END IF;
END $$;

-- 5. stock_movements (append-only ledger)
CREATE TABLE IF NOT EXISTS stock_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  drug_id UUID NOT NULL REFERENCES drugs(id) ON DELETE RESTRICT,
  batch_id UUID REFERENCES stock_batches(id) ON DELETE RESTRICT,
  type stock_movement_type NOT NULL,
  quantity_delta INTEGER NOT NULL CHECK (quantity_delta <> 0),
  reason TEXT NOT NULL CHECK (trim(reason) <> ''),
  prescription_item_id UUID REFERENCES prescription_items(id) ON DELETE SET NULL,
  created_by UUID NOT NULL REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 6. dispensations
CREATE TABLE IF NOT EXISTS dispensations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  prescription_item_id UUID NOT NULL UNIQUE REFERENCES prescription_items(id) ON DELETE RESTRICT,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  dispensed_by UUID NOT NULL REFERENCES auth.users(id),
  dispensed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 7. Indexes
CREATE INDEX IF NOT EXISTS idx_stock_batches_drug_expiry ON stock_batches (drug_id, expiry_date)
  WHERE quantity_remaining > 0;
CREATE INDEX IF NOT EXISTS idx_stock_movements_drug_created ON stock_movements (drug_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_dispensations_dispensed_at ON dispensations (dispensed_at);
CREATE INDEX IF NOT EXISTS idx_drugs_name_trgm ON drugs USING gin (lower(name) gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_visits_payment_status ON visits (payment_status);

-- 8. RLS on all stock tables
ALTER TABLE stock_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE stock_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE dispensations ENABLE ROW LEVEL SECURITY;

-- Pharmacist/owner read batches and movements; owner manages catalog via functions.
DROP POLICY IF EXISTS "Pharmacist and owner can read stock batches" ON stock_batches;
CREATE POLICY "Pharmacist and owner can read stock batches" ON stock_batches
  FOR SELECT TO authenticated
  USING (get_my_role() IN ('pharmacist', 'owner'));

DROP POLICY IF EXISTS "Pharmacist and owner can read stock movements" ON stock_movements;
CREATE POLICY "Pharmacist and owner can read stock movements" ON stock_movements
  FOR SELECT TO authenticated
  USING (get_my_role() IN ('pharmacist', 'owner'));

DROP POLICY IF EXISTS "Pharmacist and owner can read dispensations" ON dispensations;
CREATE POLICY "Pharmacist and owner can read dispensations" ON dispensations
  FOR SELECT TO authenticated
  USING (get_my_role() IN ('pharmacist', 'owner'));

-- No INSERT/UPDATE/DELETE table policies on stock tables — all writes go through
-- SECURITY DEFINER functions that enforce role checks. No DELETE policy on any stock table.

-- Drugs: everyone reads active drugs; owner manages via functions.
DROP POLICY IF EXISTS "Anyone signed in can read active drugs" ON drugs;
CREATE POLICY "Anyone signed in can read active drugs" ON drugs
  FOR SELECT TO authenticated
  USING (is_active = true);

-- Visits: pharmacist reads payment_status (flag only, no amounts).
DROP POLICY IF EXISTS "Staff and owner can read visits" ON visits;
CREATE POLICY "Staff and owner can read visits" ON visits
  FOR SELECT TO authenticated
  USING (get_my_role() IN ('owner', 'doctor', 'nurse', 'pharmacist'));

-- 9. Realtime publication (idempotent: table may already be a member)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'stock_batches'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE stock_batches;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'stock_movements'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE stock_movements;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'dispensations'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE dispensations;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'visits'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE visits;
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
