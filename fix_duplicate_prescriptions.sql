-- fix_duplicate_prescriptions.sql
-- Remove duplicate prescription_items rows already in the database.
--
-- A "duplicate" = same visit, same drug, same dose/frequency/duration/quantity/instructions.
-- Keeps the earliest-created row, deletes the rest.
--
-- Run this in the Supabase SQL Editor AFTER fix_complete_visit.sql.

WITH ranked AS (
  SELECT id,
         ROW_NUMBER() OVER (
           PARTITION BY visit_id, drug_id, dose, frequency, duration, quantity, instructions
           ORDER BY created_at ASC, id ASC
         ) AS rn
  FROM prescription_items
)
DELETE FROM prescription_items
WHERE id IN (SELECT id FROM ranked WHERE rn > 1);

-- Report how many duplicates were removed (run the SELECT separately to preview):
-- SELECT count(*) FROM (
--   SELECT id, ROW_NUMBER() OVER (
--     PARTITION BY visit_id, drug_id, dose, frequency, duration, quantity, instructions
--     ORDER BY created_at ASC, id ASC
--   ) AS rn
--   FROM prescription_items
-- ) ranked WHERE rn > 1;

NOTIFY pgrst, 'reload schema';
