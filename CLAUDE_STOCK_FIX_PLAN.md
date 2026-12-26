# Stage 4 stock/drug pricing fix — findings & plan

## Root cause (both bugs share it)

Migration `0010_billing_to_naira.sql` renamed `drugs.unit_price_kobo` → `unit_price_naira` (and the same for invoices/invoice_items/payments/services/visit_charges), and rewrote all billing functions to use `_naira` column names.

Migration `0014_pharmacy_functions.sql` (Stage 4, written AFTER 0010 but never applied to live DB) still references the OLD `unit_price_kobo` column name in three places:

1. `create_drug` — `INSERT INTO drugs (... unit_price_kobo ...) VALUES (... p_unit_price_naira ...)` — the parameter is naira but targets column `unit_price_kobo`. On a live DB where the column is `unit_price_naira`, this errors: column `unit_price_kobo` does not exist.
2. `set_drug_price` — `UPDATE drugs SET unit_price_kobo = p_unit_price_naira` — same breakage.
3. `stock_overview` — reads `d.unit_price_kobo AS internal_unit_price_naira`. On a live DB where the column is `unit_price_naira`, this raises `column d.unit_price_kobo does not exist` → the stock_overview RPC returns 400 → `/pharmacy/stock` shows "Error loading stock: column d.unit_price_kobo does not exist". Also called from App.tsx line 154 via StockListPage.

## Bug 2 — drugs missing from invoice / price not calculated

`useVisit.ts` (`completeVisitMutation`) calls RPC `complete_visit` with `p_prescriptions: JSON.stringify(consultationData.prescriptions || [])`. That double-encodes: Postgres receives a jsonb STRING scalar like `"[{...}]"`, not a jsonb array. `jsonb_array_elements` on a string scalar yields ZERO rows, so:
- no prescription_items are inserted,
- no drug invoice lines are inserted,
- drug subtotal contributes 0 → price not calculated.

The disk has `fix_complete_visit.sql` and `fix_billing_functions.sql` with the `::text::jsonb` normalization, but `fix_complete_visit.sql` incorrectly still references `_kobo` columns (`subtotal_kobo`, `unit_price_kobo`). The canonical correct version is in `fix_billing_functions.sql` (uses `_naira` + double-encoding normalization + `payment_status`).

## Canonical drug price column

`unit_price_naira` (integer, whole naira units). Migration 0010 already renamed it; all billing code uses `_naira`. Stage 4 code (`0014`) must be aligned to `unit_price_naira`. `stock_batches.unit_cost_kobo` is a separate cost column — keep as-is.

## Places that reference a drug price column

SQL:
- `supabase/migrations/0001_initial_schema.sql` — `drugs.unit_price_kobo` (original; 0010 renames it)
- `supabase/migrations/0010_billing_to_naira.sql` — renames to `unit_price_naira` ✓
- `supabase/migrations/0014_pharmacy_functions.sql` — `create_drug`, `set_drug_price`, `stock_overview` use `unit_price_kobo` ✗ BROKEN
- `supabase/fix_billing_columns_defensive.sql` — defensive rename `unit_price_kobo`→`unit_price_naira` for drugs ✓
- `supabase/fix_billing_functions.sql` — correct `complete_visit` (`_naira` + double-encoding fix) ✓
- `supabase/fix_complete_visit.sql` — `complete_visit` with double-encoding fix BUT `_kobo` columns ✗ outdated
- `supabase/fix_invoice_columns_kobo_to_naira.sql` — renames all `_kobo`→`_naira` ✓
- `supabase/fix_all_remaining.sql` — renames + correct `complete_visit` + correct `stock_overview` ✓ (comprehensive)

TypeScript (all use `unit_price_naira` already — no TS column-name bug):
- `src/features/drugs/types.ts` — `unit_price_naira`
- `src/features/pharmacy/types.ts` — `unit_price_naira` (stock overview row), `unit_cost_kobo` (batch cost — keep)
- `src/features/pharmacy/pages/AddDrugPage.tsx` — price field in naira ✓ (present, converts via parseInt)
- `src/features/pharmacy/pages/DrugDetailPage.tsx` — price field in naira ✓ (present)
- `src/features/billing/types.ts` — `unit_price_naira`, `line_total_naira`
- `src/features/visits/VisitPage.tsx` — reads `d.unit_price_naira` from catalog ✓
- `src/lib/formatters.ts` — `formatNaira`, `parseNaira` ✓

## Invoice chain end-to-end (break points marked)

1. Doctor adds drugs to `prescriptionsForm` local state (VisitPage) — OK.
2. `Save Prescriptions Draft` → `save_prescriptions_draft` RPC (0015) — handles double-encoding ✓ IF applied.
3. `Complete Visit` → `complete_visit` RPC:
   - a. Reads `drugs.unit_price_naira` per drug — breaks if column still `unit_price_kobo` (0010 not applied) → NULL price → 0 total.
   - b. `jsonb_array_elements(p_prescriptions)` on double-encoded string → zero rows → no drug lines, no prescription items. BROKEN unless double-encoding fix applied.
   - c. Invoice created with drug lines (source `drug`), qty × unit_price_naira, added to subtotal/total — correct IF a and b fixed.
4. Invoice persists; `InvoicePage`/`ReceiptPage` render `unit_price_naira`/`line_total_naira` via `formatNaira` ✓.
5. Frontend refetch after completion: `useVisit.ts` invalidates `['visit']`, `['visits','queue']`, `['visit-consultation']`, `['visit-prescriptions']` but NOT `['invoices']`, `['invoice']`, `['billing-summary']`, `['pharmacy','queue']` → invoice UI doesn't reflect new lines/total without reload. BROKEN.
6. Drug price of 0 silently adds 0 — no "No price set" flag anywhere. BROKEN (missing UX guard).

## Files to change

### SQL (run in Supabase SQL Editor, in order)

1. `supabase/diagnose_drugs.sql` (NEW) — two read-only queries to confirm live DB state:
   - `select column_name, data_type from information_schema.columns where table_schema='public' and table_name='drugs' order by ordinal_position;`
   - `select pg_get_viewdef('public.stock_overview', true);`
   Note: stock_overview is a FUNCTION not a view; `pg_get_functiondef` may be more accurate. Both queries included for diagnosis.

2. `supabase/fix_drug_pricing.sql` (NEW) — idempotent, safe on live DB:
   - Ensure `drugs.unit_price_naira` exists: if `unit_price_kobo` exists and `unit_price_naira` doesn't, rename it; if neither exists, add `unit_price_naira INTEGER NOT NULL DEFAULT 0`.
   - Recreate `create_drug` to insert into `unit_price_naira`.
   - Recreate `set_drug_price` to set `unit_price_naira`.
   - Recreate `stock_overview` to read `d.unit_price_naira`.
   - Recreate `complete_visit` to use `_naira` columns + normalize double-encoded JSON + set `payment_status='unpaid'`.
   - `NOTIFY pgrst, 'reload schema'`.

Order: run `diagnose_drugs.sql` first (read-only, user runs it), then `fix_drug_pricing.sql`.

### TypeScript (frontend)

- `src/features/visits/useVisit.ts` — `completeVisitMutation.onSuccess`: also invalidate `['invoices']`, `['invoice']`, `['billing-summary']`, `['pharmacy','queue']`.
- `src/features/visits/VisitPage.tsx` — `handleCompleteVisit`: after success, invalidate `['invoices']`, `['billing-summary']` (belt and braces; invoice page will refetch when opened). Also display drug price in the prescription list; flag `unit_price_naira === 0` as "No price set".
- `src/features/pharmacy/pages/StockListPage.tsx` — error state: show real error text + Retry button (refetches via query key invalidation / remount).

## What NOT to change (business rules preserved)

- No part payments / installments / deposits. Single-payment rule stays.
- Invoice creation only on `complete_visit` (unchanged timing).
- Money stays in naira (whole units); kobo only for batch `unit_cost_kobo` (cost, untouched).
- No RLS or security changes.
- No UI redesign.

## Verification

- `npm run build` (typecheck + vite), `npm run lint`, `bash check-secrets.sh` — all must pass.
- One git commit.
- Test checklist (user runs against live DB after migrations applied):
  1. Open /pharmacy/stock → expect list, no error.
  2. Set a price on a drug (Add drug or Edit price).
  3. Create a visit, add a prescription for that drug, complete the visit.
  4. Open the invoice → expect drug line with correct qty × price and a correct total including drugs.
  5. Drug with price 0 → "No price set" flag visible, not silently 0.
  6. Stock page error shows real message + Retry button.
