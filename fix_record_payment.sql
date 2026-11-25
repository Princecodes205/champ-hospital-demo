DROP FUNCTION IF EXISTS record_payment(UUID, TEXT, TEXT, TEXT);

CREATE OR REPLACE FUNCTION record_payment(
  p_invoice_id UUID,
  p_method TEXT,
  p_reference TEXT,
  p_idempotency_key TEXT
)
RETURNS payments AS $$
DECLARE
  v_invoice invoices%ROWTYPE;
  v_existing_payment payments%ROWTYPE;
  v_new_payment payments%ROWTYPE;
  v_receipt_number TEXT := 'RC-' || lpad(nextval('receipt_number_seq')::text, 6, '0');
BEGIN
  -- Lock the invoice row to prevent concurrent payments.
  SELECT * INTO v_invoice
  FROM invoices
  WHERE id = p_invoice_id
  FOR UPDATE;

  IF v_invoice.status = 'void' THEN
    RAISE EXCEPTION 'Cannot record payment on a void invoice.';
  END IF;

  IF v_invoice.status = 'paid' THEN
    -- Idempotency: same key returns the original payment.
    SELECT * INTO v_existing_payment
    FROM payments
    WHERE idempotency_key = p_idempotency_key
      AND invoice_id = p_invoice_id;

    IF FOUND THEN
      RETURN v_existing_payment;
    END IF;

    -- Different key on an already-paid invoice is rejected.
    RAISE EXCEPTION 'Invoice is already paid. Reverse the payment first before recording a new one.';
  END IF;

  -- Generate a receipt number (RC-...).
  INSERT INTO payments (
    invoice_id, amount_kobo, method, reference, idempotency_key, receipt_number, paid_at, created_by
  )
  VALUES (
    p_invoice_id,
    v_invoice.total_kobo,
    p_method,
    p_reference,
    p_idempotency_key,
    v_receipt_number,
    now(),
    auth.uid()
  )
  RETURNING * INTO v_new_payment;

  -- Mark the invoice as paid in full.
  UPDATE invoices
  SET status = 'paid',
      amount_paid_kobo = v_invoice.total_kobo,
      paid_at = now(),
      paid_by = auth.uid(),
      updated_at = now()
  WHERE id = p_invoice_id;

  -- Set the visit payment_status flag (same transaction).
  UPDATE visits
  SET payment_status = 'paid',
      updated_at = now()
  WHERE id = v_invoice.visit_id;

  RETURN v_new_payment;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

NOTIFY pgrst, 'reload schema';
