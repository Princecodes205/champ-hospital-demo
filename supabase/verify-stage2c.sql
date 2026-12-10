-- supabase/verify-stage2c.sql
-- Stage 2C verification: admission billing.
-- Run in Supabase SQL Editor AFTER migrations 0018, 0019 and 0020 applied.

-- ---------------------------------------------------------------------------
-- 1. day_count_rule enum exists with the three expected values.
-- ---------------------------------------------------------------------------
SELECT e.enumlabel AS day_count_rule_value
FROM pg_enum e
JOIN pg_type t ON t.oid = e.enumtypid
WHERE t.typname = 'day_count_rule'
ORDER BY e.enumsortorder;

-- ---------------------------------------------------------------------------
-- 2. invoice_items.source CHECK constraint allows 'admission'.
-- ---------------------------------------------------------------------------
SELECT conname, pg_get_constraintdef(oid) AS constraint_definition
FROM pg_constraint
WHERE conrelid = 'invoice_items'::regclass
  AND contype = 'c'
  AND pg_get_constraintdef(oid) LIKE '%admission%';

-- ---------------------------------------------------------------------------
-- 3. New columns exist on visits / services / hospital_settings.
-- ---------------------------------------------------------------------------
SELECT column_name, data_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_name = 'visits'
  AND column_name IN ('admission_service_id', 'admission_rate_naira', 'admission_day_rule', 'billable_days', 'admission_charge_naira')
ORDER BY column_name;

SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_name = 'services' AND column_name = 'is_admission_fee';

SELECT column_name, data_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_name = 'hospital_settings' AND column_name = 'day_count_rule';

-- ---------------------------------------------------------------------------
-- 4. admission_rate_changes table exists.
-- ---------------------------------------------------------------------------
SELECT table_name
FROM information_schema.tables
WHERE table_name = 'admission_rate_changes';

SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_name = 'admission_rate_changes'
ORDER BY ordinal_position;

-- ---------------------------------------------------------------------------
-- 5. Functions exist.
-- ---------------------------------------------------------------------------
SELECT routine_name
FROM information_schema.routines
WHERE routine_name IN ('billable_days', 'admission_charge', 'override_admission_rate')
ORDER BY routine_name;

-- ---------------------------------------------------------------------------
-- 6. override_admission_rate enforces owner-only (SECURITY DEFINER + owner
--    role check in body). Confirm via the function source.
-- ---------------------------------------------------------------------------
SELECT routine_name, routine_definition
FROM information_schema.routines
WHERE routine_name = 'override_admission_rate';

-- ---------------------------------------------------------------------------
-- 7. add_visit_charge rejects admission services (source contains
--    'is_admission_fee'). Confirm via function source.
-- ---------------------------------------------------------------------------
SELECT routine_name, routine_definition
FROM information_schema.routines
WHERE routine_name = 'add_visit_charge';

-- ---------------------------------------------------------------------------
-- 8. discharge_visit adds admission billing line (source contains 'admission').
-- ---------------------------------------------------------------------------
SELECT routine_name, routine_definition
FROM information_schema.routines
WHERE routine_name = 'discharge_visit';

-- ---------------------------------------------------------------------------
-- 9. complete_visit rejects 'admitted' status (routes to discharge_visit).
-- ---------------------------------------------------------------------------
SELECT routine_name, routine_definition
FROM information_schema.routines
WHERE routine_name = 'complete_visit';

-- ---------------------------------------------------------------------------
-- 10. RLS on admission_rate_changes (owner SELECT only).
-- ---------------------------------------------------------------------------
SELECT polname, polcmd, pg_get_expr(polqual, polrelid) AS using_expr
FROM pg_policy
JOIN pg_class ON pg_class.oid = polrelid
WHERE pg_class.relname = 'admission_rate_changes'
ORDER BY polname;

SELECT relrowsecurity AS rls_enabled
FROM pg_class
WHERE relname = 'admission_rate_changes';

-- ---------------------------------------------------------------------------
-- 11. Sample: admission line present on discharged admission visit invoices.
--    (Run against seeded data — each discharged admitted visit should have
--     exactly one invoice item with source = 'admission'.)
-- ---------------------------------------------------------------------------
-- SELECT vi.id AS visit_id, vi.status, vi.admitted_at, vi.discharged_at,
--        ii.source, ii.description, ii.quantity, ii.unit_price_naira, ii.line_total_naira,
--        vi.billable_days, vi.admission_charge_naira
-- FROM visits vi
-- JOIN invoices inv ON inv.visit_id = vi.id
-- JOIN invoice_items ii ON ii.invoice_id = inv.id
-- WHERE vi.status = 'completed'
--   AND vi.admitted_at IS NOT NULL
--   AND ii.source = 'admission';

-- ---------------------------------------------------------------------------
-- 12. Sample: billable_days sanity checks (all three rules, same-day stay = 1).
-- ---------------------------------------------------------------------------
-- SELECT billable_days(
--   '2026-11-24 14:32:00+01'::timestamptz,
--   '2026-11-26 10:15:00+01'::timestamptz,
--   'calendar_days'::day_count_rule
-- ) AS calendar_days,        -- expect 3
--        billable_days(
--   '2026-11-24 14:32:00+01'::timestamptz,
--   '2026-11-26 10:15:00+01'::timestamptz,
--   'elapsed_24h'::day_count_rule
-- ) AS elapsed_24h,          -- expect 2
--        billable_days(
--   '2026-11-24 14:32:00+01'::timestamptz,
--   '2026-11-26 10:15:00+01'::timestamptz,
--   'nights'::day_count_rule
-- ) AS nights;               -- expect 2

NOTIFY pgrst, 'reload schema';
