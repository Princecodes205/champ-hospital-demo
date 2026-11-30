-- 0019_admission_billing_schema.sql
-- Stage 2C: Admission billing schema + backfill for currently admitted visits.
-- Depends on 0018 (day_count_rule enum, invoice_items.source 'admission').

-- ---------------------------------------------------------------------------
-- 1. services: is_admission_fee flag (per-day admission rate services)
-- ---------------------------------------------------------------------------
ALTER TABLE services
  ADD COLUMN IF NOT EXISTS is_admission_fee BOOLEAN DEFAULT false NOT NULL;

-- ---------------------------------------------------------------------------
-- 2. hospital_settings: day_count_rule (owner-only, default calendar_days)
-- ---------------------------------------------------------------------------
ALTER TABLE hospital_settings
  ADD COLUMN IF NOT EXISTS day_count_rule day_count_rule NOT NULL DEFAULT 'calendar_days';

-- ---------------------------------------------------------------------------
-- 3. visits: admission billing fields
-- ---------------------------------------------------------------------------
ALTER TABLE visits
  ADD COLUMN IF NOT EXISTS admission_service_id UUID REFERENCES services(id);

ALTER TABLE visits
  ADD COLUMN IF NOT EXISTS admission_rate_naira INTEGER;

ALTER TABLE visits
  ADD COLUMN IF NOT EXISTS admission_day_rule day_count_rule;

ALTER TABLE visits
  ADD COLUMN IF NOT EXISTS billable_days INTEGER NOT NULL DEFAULT 0;

ALTER TABLE visits
  ADD COLUMN IF NOT EXISTS admission_charge_naira INTEGER NOT NULL DEFAULT 0
    CHECK (admission_charge_naira >= 0);

-- Rate must be positive whenever it is set (an admitted visit always has a
-- frozen rate; non-admitted visits leave it NULL).
ALTER TABLE visits
  DROP CONSTRAINT IF EXISTS visits_admission_rate_positive;

ALTER TABLE visits
  ADD CONSTRAINT visits_admission_rate_positive
  CHECK (admission_rate_naira IS NULL OR admission_rate_naira > 0);

-- ---------------------------------------------------------------------------
-- 4. admission_rate_changes (append-only audit of owner rate overrides)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS admission_rate_changes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  visit_id UUID NOT NULL REFERENCES visits(id) ON DELETE RESTRICT,
  old_rate_naira INTEGER NOT NULL CHECK (old_rate_naira > 0),
  new_rate_naira INTEGER NOT NULL CHECK (new_rate_naira > 0),
  reason TEXT NOT NULL CHECK (trim(reason) <> ''),
  changed_by UUID NOT NULL REFERENCES auth.users(id),
  changed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- RLS: owner reads only. All writes go through override_admission_rate
-- (SECURITY DEFINER). No DELETE policy — append-only.
ALTER TABLE admission_rate_changes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Owner can read admission rate changes" ON admission_rate_changes;
CREATE POLICY "Owner can read admission rate changes" ON admission_rate_changes
  FOR SELECT TO authenticated
  USING (get_my_role() = 'owner');

-- No INSERT/UPDATE/DELETE table policies — writes go through SECURITY DEFINER
-- functions that enforce role checks. No DELETE policy on this table.

-- ---------------------------------------------------------------------------
-- 5. Backfill: currently admitted visits get the default admission service,
--    its rate, and the current day-count rule. Idempotent (only fills visits
--    that lack an admission service). Leaves discharged visits and all
--    existing invoices untouched.
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  v_default_service_id UUID;
  v_default_rate INTEGER;
BEGIN
  -- Pick the cheapest active admission service as the default.
  SELECT id, unit_price_naira
  INTO v_default_service_id, v_default_rate
  FROM services
  WHERE is_active = true AND is_admission_fee = true
  ORDER BY unit_price_naira ASC, name ASC
  LIMIT 1;

  -- Only backfill if an admission service exists (seed may not have run yet).
  IF v_default_service_id IS NOT NULL THEN
    UPDATE visits
    SET admission_service_id = v_default_service_id,
        admission_rate_naira = v_default_rate,
        admission_day_rule = (SELECT day_count_rule FROM hospital_settings LIMIT 1)
    WHERE status = 'admitted'
      AND admission_service_id IS NULL;
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
