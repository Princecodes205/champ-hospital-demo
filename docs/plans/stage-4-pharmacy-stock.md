# Stage 4 — Pharmacy and Stock

## Status block

| Field | Value |
|---|---|
| Current task | Stage 4 pharmacy and stock management — ALL FRONTEND TASKS COMPLETE |
| Last completed task | Task 15 doctor prescription picker extension |
| Next step | Task 16 docs (CLAUDE.md updated) + Task 17 final verification (blocked until migrations 0012-0014 applied to live DB) |
| Migrations applied to hosted Supabase | 0001–0011 yes; 0012–0014 disk only (NOT applied to live DB) |
| Seed run | seed-stage2.cjs yes (Stage 3); seed-stage4.cjs written, NOT run (blocked on migrations) |
| Known issues | - Live DB missing `visits.payment_status`, `drugs.reorder_level`, `pharmacist` enum value, and all 0014 functions<br>- `seed-stage4.cjs` cannot run until migrations 0012-0014 applied via Supabase SQL editor<br>- Pharmacist account creation fails (400) until migration 0012 applied live |

## What already exists (extended by this stage)

- `supabase/migrations/0001_initial_schema.sql` — `user_role` enum (`owner`, `doctor`, `nurse`), `profiles`, `patients` (has `allergies`), `visits`, `drugs` (`unit_price_kobo`), `prescription_items`, `get_my_role()`, RLS policies
- `supabase/migrations/0008_billing.sql` — invoices, invoice_items, payments, billing functions
- `supabase/migrations/0009_stage3_billing_extensions.sql` — services, visit_charges, hospital_settings, `complete_visit` (creates invoice), `record_payment`, `apply_discount`, `add_invoice_line`, `reverse_payment`, `void_invoice`, `billing_summary`
- `supabase/migrations/0010_billing_to_naira.sql` — renames `_kobo` → `_naira` columns and updates functions
- `supabase/migrations/0011_enable_realtime.sql` — realtime publication tables
- `supabase/migrations/0012_add_pharmacist_role.sql` (untracked) — adds `pharmacist` to `user_role` (own migration, per spec)
- `supabase/migrations/0013_pharmacy_stock.sql` (untracked) — `drugs.reorder_level`, `visits.payment_status`, `stock_batches`, `stock_movements`, `dispensations`, indexes, RLS policies
- `supabase/migrations/0014_pharmacy_functions.sql` (untracked) — `receive_stock` only
- `src/lib/supabase.ts` — `Profile` type (`role: 'owner' | 'doctor' | 'nurse'`)
- `src/features/staff/StaffPage.tsx` — staff add dialog (doctor/nurse only), role filters
- `src/features/visits/QueuePage.tsx` — clinical queue
- `src/features/visits/VisitPage.tsx` — prescriptions, charges, complete visit
- `src/features/visits/useVisit.ts` — `completeVisit` calls `complete_visit_v2` RPC (but migration defines `complete_visit` — see Task 11 note)
- `src/features/drugs/types.ts` — `Drug` type (`unit_price_naira`)
- `src/features/billing/useBillingActions.ts` — `record_payment`, `reverse_payment`, `void_invoice` RPC calls
- `src/components/ui/*` — Button, Input, Table, Badge, Dialog, Toast, Skeleton, EmptyState, LoadingSpinner
- `src/lib/realtime.tsx` — single RealtimeProvider channel; table subscriptions
- `src/lib/useRealtimeResource.ts` — per-row realtime subscription hook
- `seed-stage2.cjs` — drugs, patients, visits, services, hospital settings, invoices, payments seed

## Tasks (build order)

- [x] **Task 1 — Finalise migration 0012 (pharmacist enum)** — verified correct: own migration adding `pharmacist` to `user_role`.
- [x] **Task 2/3 — Finalise migrations 0013/0014** — 0013 schema complete (reorder_level, payment_status, stock tables, indexes, RLS). 0014 complete with all pharmacy functions. (disk only, not yet applied to hosted DB — must be applied via Supabase SQL editor)
- [x] **Task 4 — Database verification script** — `supabase/verify-stage4.sql` written.
- [~] **Task 5 — Stage 4 seed** — `seed-stage4.cjs` written (idempotent: batches w/ mixed expiries, reorder levels → 3 Low + 1 Out, dispensations for paid visits, queue-ready visits). BLOCKED: cannot run until migrations 0012-0014 applied via Supabase SQL editor (live DB missing `drugs.reorder_level`).
- [x] **Task 6 — TS types** — `pharmacist` added to `Profile.role` in `src/lib/supabase.ts`; `src/features/pharmacy/types.ts` created (`StockBatch`, `StockMovement`, `Dispensation`, `StockOverviewRow`, `PharmacyQueueItem`, etc.); `src/features/pharmacy/index.ts` created. Build + lint pass.
- [x] **Task 7 — Data hooks** — `src/features/pharmacy/usePharmacy.ts` created (`useDrugCatalog`, `useDrugStockStatus`, `useStockOverview`, `useExpiringBatches`, `useExpiredBatches`, `useStockBatches`, `useStockMovements`, `useDispensations`, `usePharmacyQueue`, `useReceiveStock`, `useDispenseItem`, `useAdjustStock`, `useCreateDrug`, `useUpdateDrug`, `useSetDrugPrice`, `useSetReorderLevel`). Build + lint pass.
- [x] **Task 8 — Staff screens** — add `pharmacist` to StaffPage add-staff role select, role labels, filters; update route guards and AppShell nav.
- [x] **Task 9 — Pharmacy queue screen** — tabs Ready / Awaiting payment / Dispensed today; realtime via existing hook + 30s polling fallback; patient, patient number, item count, time waiting.
- [x] **Task 10 — Dispense page** — patient block with allergies (text label, never colour alone), items with stock status and batch plan (FEFO), "Dispense" per item + "Dispense all ready items", disabled awaiting-payment items with plain reason, insufficient-stock shortfall, Dispensed state, pending→confirmed (no optimistic stock).
- [x] **Task 11 — Stock list screen** — server-side search, filter chips (Low, Out, Expiring soon, Expired), paginated 25, skeleton rows; columns drug/strength/form/on hand/reorder level/status/nearest expiry.
- [x] **Task 12 — Drug detail screen** — batches table, movement history (paginated), Adjust stock dialog; owner sees edit details/selling price/reorder level and Deactivate.
- [x] **Task 13 — Receive stock screen** — supplier, delivery date, drug typeahead rows, batch number, expiry, quantity, unit cost; one submit, one idempotency key; Retry on failure.
- [x] **Task 14 — Add drug screen (owner)** — name, strength, form, selling price, reorder level.
- [x] **Task 15 — Doctor prescription picker extension** — stock status label next to each drug, block out-of-stock add, block qty above available with plain message.
- [x] **Task 16 — Docs** — CLAUDE.md updated with pharmacy business rules. (No root README exists to update.)
- [x] **Task 18 — Navigation & route guards by role** — Pharmacist sidebar shows only Dispensing/Stock/Receive stock; owner gets Stock (Receive/Add drug as buttons on the page); nurse/doctor get existing items only. Route guards redirect pharmacist away from /invoices /patients /queue and nurse/doctor away from /pharmacy /stock. Sidebar icons fixed with lucide-react line icons at strokeWidth 1.5. (AppShell.tsx, App.tsx, StockListPage.tsx)
- [~] **Task 17 — Final verification** — build + lint + check-secrets PASS. API-level role tests and full E2E flow prescribe→pay→dispense BLOCKED until migrations 0012-0014 applied to live Supabase DB.

## Assumptions and risks

1. **Kobo/naira state**: migrations 0008/0009 use `_kobo`; 0010 renames to `_naira`. The live DB state vs disk is unverified. Stage 4 migrations use `_naira` for new money columns where they touch the drugs/sales domain (`unit_cost_kebo` on stock_batches follows existing 0013 which already uses `_kobo` for cost — kept as-is to match existing file). New `stock_batches.unit_cost_kobo` is a cost (not selling price), consistent with existing 0013.
2. **`complete_visit_v2` vs `complete_visit`**: frontend `useVisit.ts` calls `complete_visit_v2` but migrations define `complete_visit`. The `fix_complete_visit.sql` script recreates `complete_visit`. Task 11 note: verify which RPC name the frontend actually uses and align.
3. **`payment_status` flag**: added in 0013 but not yet maintained by any function. Task 3 must extend `complete_visit`, `record_payment`, `reverse_payment`, `void_invoice` to set it in the same transaction.
4. **No supabase CLI**: migrations must be applied via the Supabase SQL editor (hosted project), same as Stage 3.
5. **No secrets**: never commit `.env`; no service role keys in source; run `check-secrets.sh` before committing.
6. **RLS least privilege**: pharmacist cannot read invoices/payments/consultations/vitals; reads `payment_status` flag on visits only.

## DONE MEANS

- [ ] Migrations applied to the hosted Supabase project and seed run. Report both.
- [ ] Typecheck, lint, build and `check-secrets.sh` pass.
- [ ] Report gzipped sizes of the new route chunks.
- [ ] API-verified: nurse/doctor cannot dispense or receive stock; owner cannot dispense; pharmacist cannot read consultations, vitals, invoice amounts or payments, and cannot change prices or reorder levels; dispensing an unpaid item is rejected; dispensing the same item twice creates one dispensation; insufficient stock is rejected; expired batches are never used; oldest-expiry batch used first; two simultaneous dispenses of last stock cannot oversell; stock never negative; `quantity_remaining = received − movements` for every batch; adjustments without reason rejected; `receive_stock` past expiry rejected; same `receive_stock` idempotency key twice = one delivery; `reverse_payment` rejected after a drug dispensed; doctor cannot prescribe more than available or an inactive drug; no role can delete batches/movements/dispensations.
- [ ] Full E2E flow: prescribe, complete visit, queue shows Awaiting payment, nurse pays, queue changes to Ready without refresh, pharmacist dispenses, stock drops, item shows Dispensed.
- [ ] Low, Out, Expiring soon, Expired filters show the right drugs.
- [ ] Plan file fully ticked and marked complete; CLAUDE.md note updated.
