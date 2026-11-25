-- fix_save_prescriptions.sql
-- Creates save_prescriptions_draft(p_visit_id, p_prescriptions) RPC.
-- SECURITY DEFINER so it bypasses RLS — works for any authenticated role.
-- Deletes all existing prescriptions for the visit, then inserts the current form.
-- Run this in Supabase SQL Editor.

DROP FUNCTION IF EXISTS save_prescriptions_draft(uuid, jsonb);

CREATE OR REPLACE FUNCTION save_prescriptions_draft(
  p_visit_id UUID,
  p_prescriptions JSONB
)
RETURNS VOID AS $$
DECLARE
  item JSONB;
BEGIN
  -- Delete existing prescriptions for this visit.
  DELETE FROM prescription_items WHERE visit_id = p_visit_id;

  -- Insert current form prescriptions.
  IF jsonb_typeof(p_prescriptions) = 'array' THEN
    FOR item IN SELECT * FROM jsonb_array_elements(p_prescriptions) LOOP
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
