-- supabase/verify-stage2b.sql
-- Stage 2B verification: admission/discharge + full patient record.
-- Run in Supabase SQL Editor AFTER migrations 0016 and 0017 applied.

-- 1. `admitted` enum value exists on visit_status.
SELECT enumlabel AS admitted_value
FROM pg_enum
WHERE typname = 'visit_status' AND enumlabel = 'admitted';

-- 2. New columns exist.
SELECT column_name, data_type
FROM information_schema.columns
WHERE table_name = 'visits' AND column_name IN ('admitted_at', 'discharged_at', 'ward');

SELECT column_name, data_type
FROM information_schema.columns
WHERE table_name = 'patients' AND column_name = 'past_medical_history';

-- 3. Admission/discharge RPC functions exist.
SELECT routine_name
FROM information_schema.routines
WHERE routine_name IN ('admit_visit', 'discharge_visit')
ORDER BY routine_name;

-- 4. Sample admission flow assertions (run against seeded data).
--    -- Pick an admitted visit and confirm fields are populated:
--    SELECT id, status, admitted_at, discharged_at, ward
--    FROM visits
--    WHERE status = 'admitted'
--    LIMIT 1;
--    -- Expect: status='admitted', admitted_at set, discharged_at NULL, ward set.

--    -- Pick a completed visit that was previously admitted:
--    SELECT id, status, admitted_at, discharged_at
--    FROM visits
--    WHERE status = 'completed' AND discharged_at IS NOT NULL
--    LIMIT 1;
--    -- Expect: status='completed', admitted_at set, discharged_at set.

--    -- Confirm a patient carries past_medical_history:
--    SELECT id, past_medical_history
--    FROM patients
--    WHERE past_medical_history IS NOT NULL
--    LIMIT 1;
