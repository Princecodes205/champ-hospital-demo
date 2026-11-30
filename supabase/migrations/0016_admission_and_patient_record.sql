-- 0016_admission_and_patient_record.sql
-- Stage 2B: Visit workflow, admission and full patient record.
--
-- 1. Add `admitted` to the visit_status enum (own statement; Postgres does not
--    allow using a new enum value in the same transaction that adds it).
ALTER TYPE visit_status ADD VALUE 'admitted';

-- 2. Admission/discharge fields on visits.
ALTER TABLE visits
  ADD COLUMN IF NOT EXISTS admitted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS discharged_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS ward TEXT;

-- 3. Past medical history on patients (patient-level, carried across visits).
ALTER TABLE patients
  ADD COLUMN IF NOT EXISTS past_medical_history TEXT;

NOTIFY pgrst, 'reload schema';
