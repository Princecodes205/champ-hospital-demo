-- 0017_admission_functions.sql
-- Stage 2B: admit_visit / discharge_visit RPC functions.
-- Doctor/owner only. SECURITY DEFINER with fixed search_path.

-- 1. admit_visit: move a completed visit to admitted.
DROP FUNCTION IF EXISTS admit_visit(uuid, text, uuid);

CREATE OR REPLACE FUNCTION admit_visit(
  p_visit_id UUID,
  p_ward TEXT,
  p_user_id UUID
)
RETURNS VOID AS $$
DECLARE
  v_status visit_status;
  v_role text;
BEGIN
  v_role := get_my_role();

  IF v_role NOT IN ('doctor', 'owner') THEN
    RAISE EXCEPTION 'Unauthorized: only doctor or owner can admit a visit';
  END IF;

  -- Lock the visit row.
  SELECT status INTO v_status
  FROM visits
  WHERE id = p_visit_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Visit not found';
  END IF;

  IF v_status <> 'completed' THEN
    RAISE EXCEPTION 'Visit must be completed before admission (current status: %).', v_status;
  END IF;

  IF v_status = 'admitted' THEN
    RAISE EXCEPTION 'Visit is already admitted.';
  END IF;

  UPDATE visits
  SET status = 'admitted',
      admitted_at = now(),
      ward = p_ward,
      updated_at = now()
  WHERE id = p_visit_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- 2. discharge_visit: move an admitted visit back to completed.
DROP FUNCTION IF EXISTS discharge_visit(uuid, uuid);

CREATE OR REPLACE FUNCTION discharge_visit(
  p_visit_id UUID,
  p_user_id UUID
)
RETURNS VOID AS $$
DECLARE
  v_status visit_status;
  v_role text;
BEGIN
  v_role := get_my_role();

  IF v_role NOT IN ('doctor', 'owner') THEN
    RAISE EXCEPTION 'Unauthorized: only doctor or owner can discharge a visit';
  END IF;

  -- Lock the visit row.
  SELECT status INTO v_status
  FROM visits
  WHERE id = p_visit_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Visit not found';
  END IF;

  IF v_status <> 'admitted' THEN
    RAISE EXCEPTION 'Visit must be admitted before discharge (current status: %).', v_status;
  END IF;

  UPDATE visits
  SET status = 'completed',
      discharged_at = now(),
      updated_at = now()
  WHERE id = p_visit_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

NOTIFY pgrst, 'reload schema';
