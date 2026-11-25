import { z } from 'zod';

/** Stage 4 — Pharmacy & stock management types. */

/* ── Stock batch ────────────────────────────────────────────────────── */
export const stockBatchSchema = z.object({
  id: z.string(),
  drug_id: z.string(),
  batch_number: z.string(),
  expiry_date: z.string(),
  quantity_received: z.number().int().nonnegative(),
  quantity_remaining: z.number().int().nonnegative(),
  unit_cost_kobo: z.number().int().nonnegative(),
  supplier: z.string().nullable(),
  received_at: z.string(),
  received_by: z.string().nullable(),
  idempotency_key: z.string(),
  created_at: z.string(),
});

export type StockBatch = z.infer<typeof stockBatchSchema>;

/* ── Stock movement ─────────────────────────────────────────────────── */
export const stockMovementSchema = z.object({
  id: z.string(),
  drug_id: z.string(),
  batch_id: z.string().nullable(),
  type: z.enum([
    'receive',
    'dispense',
    'adjust_damaged',
    'adjust_expired',
    'adjust_count',
    'adjust_other',
  ]),
  quantity_delta: z.number().int(),
  reason: z.string(),
  prescription_item_id: z.string().nullable(),
  created_by: z.string(),
  created_at: z.string(),
});

export type StockMovement = z.infer<typeof stockMovementSchema>;

export type StockMovementType =
  | 'receive'
  | 'dispense'
  | 'adjust_damaged'
  | 'adjust_expired'
  | 'adjust_count'
  | 'adjust_other';

export const STOCK_MOVEMENT_LABELS: Record<StockMovementType, string> = {
  receive: 'Receive',
  dispense: 'Dispense',
  adjust_damaged: 'Damaged',
  adjust_expired: 'Expired',
  adjust_count: 'Count adjustment',
  adjust_other: 'Other adjustment',
};

/* ── Dispensation ───────────────────────────────────────────────────── */
export const dispensationSchema = z.object({
  id: z.string(),
  prescription_item_id: z.string(),
  quantity: z.number().int().positive(),
  dispensed_by: z.string(),
  dispensed_at: z.string(),
});

export type Dispensation = z.infer<typeof dispensationSchema>;

/* ── Stock overview row (from stock_overview RPC) ───────────────────── */
export const stockOverviewRowSchema = z.object({
  drug_id: z.string(),
  name: z.string(),
  strength: z.string(),
  form: z.string(),
  unit_price_naira: z.number().int(),
  reorder_level: z.number().int(),
  on_hand: z.number().int(),
  nearest_expiry: z.string().nullable(),
  status: z.enum(['out', 'low', 'in_stock']),
});

export type StockOverviewRow = z.infer<typeof stockOverviewRowSchema>;

export type StockStatus = 'out' | 'low' | 'in_stock';

export const STOCK_STATUS_LABELS: Record<StockStatus, string> = {
  out: 'Out of stock',
  low: 'Low stock',
  in_stock: 'In stock',
};

export const STOCK_STATUS_VARIANT: Record<StockStatus, 'error' | 'warning' | 'default'> = {
  out: 'error',
  low: 'warning',
  in_stock: 'default',
};

/* ── Pharmacy queue item (from pharmacy_queue RPC) ──────────────────── */
export const prescriptionItemInQueueSchema = z.object({
  prescription_item_id: z.string(),
  drug_id: z.string(),
  drug_name: z.string(),
  strength: z.string(),
  form: z.string(),
  dose: z.string(),
  frequency: z.string(),
  duration: z.string().optional(),
  quantity: z.number().int(),
  instructions: z.string(),
  dispensed: z.boolean(),
});

export type PrescriptionItemInQueue = z.infer<typeof prescriptionItemInQueueSchema>;

export const pharmacyQueueItemSchema = z.object({
  visit_id: z.string(),
  patient_name: z.string(),
  patient_number: z.string(),
  allergies: z.string(),
  payment_status: z.enum(['unpaid', 'paid', 'void']),
  created_at: z.string(),
  time_waiting: z.string(),
  items: z.array(prescriptionItemInQueueSchema),
});

export type PharmacyQueueItem = z.infer<typeof pharmacyQueueItemSchema>;

/* ── Queue tabs ─────────────────────────────────────────────────────── */
export type PharmacyQueueTab = 'ready' | 'awaiting-payment' | 'dispensed-today';

export const PHARMACY_QUEUE_TABS: Record<PharmacyQueueTab, string> = {
  'ready': 'Ready to dispense',
  'awaiting-payment': 'Awaiting payment',
  'dispensed-today': 'Dispensed today',
};

/* ── Receive stock input ────────────────────────────────────────────── */
export const receiveStockLineSchema = z.object({
  drug_id: z.string(),
  batch_number: z.string().min(1, 'Batch number is required'),
  expiry_date: z.string(),
  quantity: z.number().int().positive('Quantity must be greater than zero'),
  unit_cost_kobo: z.number().int().nonnegative(),
});

export type ReceiveStockLine = z.infer<typeof receiveStockLineSchema>;

/* ── Adjust stock input ─────────────────────────────────────────────── */
export const adjustStockSchema = z.object({
  batch_id: z.string(),
  type: z.enum([
    'adjust_damaged',
    'adjust_expired',
    'adjust_count',
    'adjust_other',
  ]),
  quantity: z.number().int().positive('Quantity must be greater than zero'),
  reason: z.string().min(1, 'A reason is required'),
});

export type AdjustStockInput = z.infer<typeof adjustStockSchema>;
