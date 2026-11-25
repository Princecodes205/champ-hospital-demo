-- fix_read_prescriptions.sql
-- Creates get_prescriptions_for_visit(p_visit_id) RPC.
-- SECURITY DEFINER so it bypasses RLS — works for any authenticated role.
-- Returns prescription items WITH drug name/strength/form for display.
-- Run this in Supabase SQL Editor.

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
