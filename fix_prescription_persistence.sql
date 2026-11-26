-- fix_prescription_persistence.sql
-- Root-cause fix: prescriptions written by save_prescriptions_draft /
-- complete_visit do not persist because the frontend sends p_prescriptions
-- as a double-encoded JSON string (JSON.stringify(...)), which arrives in
-- Postgres as a jsonb STRING scalar, not a jsonb array.
--
-- Run this in Supabase SQL Editor.
--
-- This file contains:
--   1. save_prescriptions_draft — handles double-encoded JSON string input
--   2. get_prescriptions_for_visit — read RPC (SECURITY DEFINER) so reads work for all roles
--   3. RLS SELECT policies on prescription_items for pharmacist and owner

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
  -- The frontend does JSON.stringify(items), so Postgres receives a jsonb
  -- string scalar like '"[{...}]"' instead of a jsonb array [{...}].
  -- For a jsonb string scalar, ::text gives the JSON-quoted string (with
  -- outer double quotes). Trim those outer quotes and re-parse as jsonb.
  v_prescriptions := CASE
    WHEN p_prescriptions IS NULL THEN '[]'::jsonb
    WHEN jsonb_typeof(p_prescriptions) = 'array' THEN p_prescriptions
    WHEN jsonb_typeof(p_prescriptions) = 'string' THEN
      CASE
        WHEN trim(BOTH '"' FROM p_prescriptions::text) = '' THEN '[]'::jsonb
        ELSE trim(BOTH '"' FROM p_prescriptions::text)::jsonb
      END
    ELSE '[]'::jsonb
  END;

  -- Delete existing prescriptions for this visit (draft replaces all).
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

NOTIFY pgrst, 'reload schema';

-- ---------------------------------------------------------------------------
-- 2. get_prescriptions_for_visit: read RPC (SECURITY DEFINER)
-- ---------------------------------------------------------------------------

DROP FUNCTION IF EXISTS get_prescriptions_for_visit(uuid);

CREATE OR REPLACE FUNCTION get_prescriptions_for_visit(
  p_visit_id UUID
)
RETURNS TABLE (
  id UUID,
  visit_id UUID,
  drug_id UUID,
  dose TEXT,
  frequency TEXT,
  duration TEXT,
  quantity INTEGER,
  instructions TEXT,
  created_at TIMESTAMPTZ,
  drug_name TEXT,
  strength TEXT,
  form TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  SELECT
    pi.id,
    pi.visit_id,
    pi.drug_id,
    pi.dose,
    pi.frequency,
    pi.duration,
    pi.quantity,
    pi.instructions,
    pi.created_at,
    d.name AS drug_name,
    d.strength,
    d.form
  FROM prescription_items pi
  JOIN drugs d ON d.id = pi.drug_id
  WHERE pi.visit_id = p_visit_id
  ORDER BY pi.created_at ASC;
END;
$$;

NOTIFY pgrst, 'reload schema';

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
