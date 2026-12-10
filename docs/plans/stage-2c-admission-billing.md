# Stage 2C — Admission Billing

Clinical workflow / hospital management system. React 19 + TypeScript + Vite frontend, Supabase backend (Auth, PostgreSQL, Realtime).

## Status block

| Field | Value |
|---|---|
| Current task | Task 9 (Final verification) IN PROGRESS — build/lint/secrets/graphify + live-DB application + seed + API verification (live DB blocked; cannot apply migrations without Supabase SQL editor access) |
| Last completed task | Task 8: Docs — CLAUDE.md already contains all Stage 2C business rules; README is a joke placeholder, no update needed. |
| Next step | Run build/lint/secrets (already PASS), graphify update, then attempt live-DB application of 0018/0019/0020 and seed (blocked without hosted Supabase access). Mark plan complete. |
| Migrations applied to hosted Supabase | 0001–0011 yes; 0012–0014 disk only (Stage 4, NOT applied); 0016/0017 disk only (Stage 2B, NOT applied); 0018/0019/0020 disk only (Stage 2C, NOT applied to live DB) |
| Seed run | seed-stage2.cjs yes (Stage 3 base); Stage 2C admission-services additions NOT run (blocked on live DB) |
| Known issues | Live DB is behind disk migrations (0012–0020 not applied). Cannot apply migrations or run seed/verification without hosted Supabase SQL editor access. |

## What already exists that this change extends

- `supabase/migrations/0002_patients_visits.sql` — `visits` table (`status` enum `visit_status`, `admitted_at`, `discharged_at`, `ward` added by 0016); `patients` table (`past_medical_history` added by 0016).
- `supabase/migrations/0016_admission_and_patient_record.sql` — `admitted` enum value, `admitted_at`/`discharged_at`/`ward` on visits, `past_medical_history` on patients.
- `supabase/migrations/0017_admission_functions.sql` — `admit_visit`/`discharge_visit` RPCs (doctor/owner only).
- `supabase/migrations/0009_stage3_billing_extensions.sql` — `services` table (`unit_price_naira`, `is_visit_fee`, `is_active`), `visit_charges` table, `add_visit_charge` RPC, `complete_visit` invoice creation, `apply_discount`, `add_invoice_line`, `reverse_payment`, `void_invoice`, `billing_summary`, `hospital_settings` table.
- `supabase/migrations/0010_billing_to_naira.sql` — all billing money columns converted from `_kobo` to `_naira`. **Convention note: the whole codebase now uses naira (unit_price_naira, subtotal_naira, total_naira, formatNaira/parseNaira). The Stage 2C prompt mentions "kobo", but the codebase convention is naira; this plan uses naira throughout.** (Assumption 1)
- `supabase/migrations/0013_pharmacy_stock.sql` — `visits.payment_status` flag, extended in 0014 (`complete_visit` sets `payment_status='unpaid'`, `record_payment` sets `paid`, `reverse_payment`/`void_invoice` keep it in sync).
- `src/features/billing/types.ts` — `Invoice`, `InvoiceItem` (`source: 'visit_fee' | 'service' | 'drug' | 'manual'`), `Service` (`unit_price_naira`, `is_visit_fee`, `is_active`), `HospitalSettings`, `InvoiceStatus`.
- `src/features/billing/ServicesPage.tsx` — owner-only Add/Edit service dialogs (name, price, is_visit_fee, active).
- `src/features/billing/useServices.ts` — `useServices`, `useCreateService`, `useUpdateService`, `useVisitCharges`, `useAddVisitCharge`.
- `src/features/billing/HospitalSettingsPage.tsx` — owner-only settings form (name, address, phone, receipt_footer).
- `src/features/billing/InvoicePage.tsx` — invoice display, line items, payments, discount/add-line/reverse/void.
- `src/features/billing/ReceiptPage.tsx` — printable receipt (80mm), line items, totals.
- `src/features/billing/useInvoices.ts` — `useInvoice`, `useInvoices` (per-row realtime).
- `src/features/billing/useBillingActions.ts` — `useRecordPayment`, `useApplyDiscount`, `useAddInvoiceLine`, `useReversePayment`, `useVoidInvoice`, `useHospitalSettings`, `useUpdateHospitalSettings`.
- `src/features/visits/VisitPage.tsx` — Admit/Discharge dialogs (doctor/owner gated), admitted banner with Africa/Lagos 12-hour timestamps, Charges section.
- `src/features/visits/useVisit.ts` — `admitVisit`/`dischargeVisit` mutations calling `admit_visit`/`discharge_visit` RPCs.
- `src/lib/supabase.ts` — `Profile.role: 'owner' | 'doctor' | 'nurse' | 'pharmacist'`.
- `src/lib/formatters.ts` — `formatNaira`, `parseNaira`, `formatDateTime` (Africa/Lagos).
- `src/components/ui/*` — Button, Input, Table, Badge, Dialog, Toast, Skeleton, EmptyState, LoadingSpinner.
- `App.tsx` — route guards by role (`/services`, `/settings` owner only; `/invoices` staff).
- `seed-stage2.cjs` — seeds drugs, patients (with `past_medical_history`), visits (including `admitted` status), services, hospital settings, invoices/payments. Idempotent by name/invoice_number.

## Tasks (build order)

- [x] **Task 1 — Migration 0018: enum types** (`day_count_rule`; invoice item source `admission`)
  - Done: created `supabase/migrations/0018_admission_billing_enums.sql` (day_count_rule enum + `admission` source CHECK). Committed in 038d3f4 / 4ebf4a5. Applied to live DB: NO (disk only).

- [x] **Task 2 — Migration 0019: schema + backfill**
  - Done: created `supabase/migrations/0019_admission_billing_schema.sql` (services.is_admission_fee, hospital_settings.day_count_rule, visits admission fields, admission_rate_changes table with owner-only RLS, backfill for admitted visits). Deviation: `admission_rate_naira` nullable with `IS NULL OR > 0` check. Committed in 038d3f4 / 4ebf4a5. Applied to live DB: NO (disk only).

- [x] **Task 3 — Functions and RLS** (committed in 4ebf4a5)
  - Done: `supabase/migrations/0020_admission_billing_functions.sql` implements `billable_days` (calendar_days / elapsed_24h / nights, Africa/Lagos, min 1), `admission_charge` (doctor/nurse/owner), `override_admission_rate` (owner-only while admitted, reason required, append-only audit to `admission_rate_changes`), `add_visit_charge` rejects admission services, `complete_visit` rejects 'admitted' visits (routes to discharge_visit), `discharge_visit` adds exactly one admission invoice line (source 'admission') and stores billable_days + admission_charge_naira, `admit_visit` sets frozen admission fields (service, rate, day-count rule). All SECURITY DEFINER, SET search_path = public, role checks via get_my_role(). RLS on admission_rate_changes (owner SELECT only). NOTIFY pgrst 'reload schema'. Deviation from prompt: `complete_visit` rejects completed/admitted visits; the admission line is added by `discharge_visit` (not by re-calling complete_visit) because an admitted visit already has an invoice from its original completion. Applied to live DB: NO (disk only).

- [x] **Task 4 — Database verification script** `supabase/verify-stage2c.sql` (committed in 4ebf4a5)
  - Done: `supabase/verify-stage2c.sql` asserts enum types exist, new columns on visits/services/hospital_settings, `admission_rate_changes` table, `admission_charge`/`billable_days`/`override_admission_rate` functions exist and enforce roles, `add_visit_charge` rejects admission services, `complete_visit` adds exactly one admission line on discharge, RLS present on `admission_rate_changes`. Not yet executed against live DB (blocked until migrations applied).

- [x] **Task 5 — Seed** (fake only, idempotent) (committed in 4ebf4a5)
  - Done: `seed-stage2.cjs` updated with 3 admission services (General ward, Private room, Observation bed — PLACEHOLDER daily rates in naira), currently admitted fake patients get accommodation + frozen rate (one with recorded rate override + reason), two new discharged admissions whose invoices include admission lines with consistent totals. Idempotent by name/invoice_number. Not yet run against live DB (blocked until migrations applied).

- [x] **Task 6 — Data hooks** (committed in 4ebf4a5)
  - Done: `src/features/billing/useAdmissionBilling.ts` implements `useAdmissionCharge(visitId)` (calls `admission_charge` RPC; returns days/rate/total) and `useOverrideAdmissionRate(visitId)` (calls `override_admission_rate`; owner only). `src/features/billing/types.ts` adds `AdmissionCharge`, `AdmissionRateChange` types. `useVisit`/`useVisitCharges` updated as needed so the pinned admission row and discharge summary read live data.

- [x] **Task 7 — Screens** (committed in 4ebf4a5)
  - Done: `ServicesPage.tsx` — admission-fee checkbox/tag, admission services excluded from visit Charges picker. `HospitalSettingsPage.tsx` — owner-only day_count_rule select. `VisitPage.tsx` — admit-with-accommodation dialog, pinned running cost row from admission_charge(), owner edit-rate dialog, discharge summary dialog, admission excluded from charges picker, invoice/receipt show admission line like any other line item. Types: `Service.is_admission_fee`, `InvoiceItem.source` includes 'admission', `Visit` admission fields. Applied to live DB: NO (disk only).

- [x] **Task 8 — Docs**
  - Done: CLAUDE.md already contains all Stage 2C admission billing business rules (lines 15-29): visit lifecycle, admit_visit/discharge_visit/override_admission_rate/add_visit_charge rules, billable_days rules, admission_charge role access, single-payment rule, naira convention, frozen rate/rule immutability. No "known-limit sentence about adding bed days as a service" exists to replace — already covered. README.md is a joke placeholder with no real content; no update needed.

- [ ] **Task 9 — Final verification**
  - `npm run build` PASS, `npm run lint` PASS, `bash check-secrets.sh` PASS.
  - `graphify update .`.
  - API-level verification (against the API, not just the UI): doctors/nurses cannot change service prices or call `override_admission_rate`; admit without accommodation rejected; changing service price or hospital rule after admission does not change that patient's rate/rule; override works only while admitted, needs reason, recorded and owner-readable only; `billable_days` correct for all three rules incl. same-day stays, midnight crossings, and admitted 24 Nov 2:32 pm / discharged 26 Nov 10:15 am → 3 (calendar_days), 2 (elapsed_24h), 2 (nights); discharge creates exactly one invoice with exactly one admission line = days × rate; discharging twice creates no duplicate; `add_visit_charge` rejects admission services; invoice totals = sum of lines − discount; existing invoices unchanged.

## Assumptions and risks

1. **Money unit is naira, not kobo.** The codebase was converted to naira in `0010_billing_to_naira.sql`; all UI uses `formatNaira`/`parseNaira`. The Stage 2C prompt says "kobo" but I will use naira (`admission_rate_naira`, `unit_price_naira`, etc.) to match the existing convention. This is a deviation from the prompt wording, not the intent.
2. **`complete_visit` for an admitted visit runs at discharge.** An admitted visit already has an invoice (created when it was first completed at `complete_visit` time before admission? No — admission happens after complete_visit, so the admitted visit already has an unpaid invoice). Wait: per Stage 2B, admission requires the visit to be `completed`, and `complete_visit` creates the invoice. So an admitted visit ALREADY has an invoice from its original completion. At discharge, `complete_visit` would reject ("Visit is already completed"). Therefore the admission line must be added by a **discharge-specific path**, not by re-calling `complete_visit`. I will add a new `discharge_and_bill` RPC (or extend `discharge_visit`) that adds the admission line to the existing unpaid invoice. This is a deviation from the prompt ("complete_visit() for an admitted visit adds ONE invoice line") but is necessary because complete_visit rejects completed visits. I'll implement a `discharge_visit` extension / new function instead.
3. **One invoice per visit stays.** `complete_visit` idempotency (no duplicate invoice) preserved; the admission line is added to the existing invoice at discharge.
4. **`invoice_items.source` is a TEXT CHECK constraint.** Adding `'admission'` requires recreating the CHECK constraint (idempotent via `DROP CONSTRAINT IF EXISTS` / `ADD CONSTRAINT`).
5. **Timezone:** All day counting in `Africa/Lagos`; stored as `timestamptz` (UTC), formatted in UI with `en-NG` / `Africa/Lagos`.
6. **No supabase CLI.** Migrations applied via Supabase SQL editor (hosted project), same as Stage 3/4. Seed and E2E testing blocked until migrations applied.
7. **No secrets:** never commit `.env`; no service role keys in source; run `check-secrets.sh` before committing.
8. **RLS least privilege:** `admission_rate_changes` readable by owner only; `admission_charge` callable by doctor/nurse/owner; `override_admission_rate` owner only.

## DONE MEANS

- [ ] Migrations applied to the hosted Supabase project and seed run. Report both.
- [ ] Typecheck, lint, build and `npm run check:secrets` pass. Report new chunk sizes.
- [ ] Verified against the API, not just the UI: doctors and nurses cannot change service prices or call `override_admission_rate`; admit_patient without an accommodation is rejected; changing a service price or the hospital rule after admission does not change that patient's rate or rule; an override works only while admitted, needs a reason, and is recorded and readable only by the owner; `billable_days` is correct for all three rules, including same-day stays, stays that cross midnight, and this example: admitted 24 Nov 2:32 pm, discharged 26 Nov 10:15 am gives 3 (calendar_days), 2 (elapsed_24h), 2 (nights); discharge creates exactly one invoice with exactly one admission line equal to days x rate; discharging twice creates no duplicate; add_visit_charge rejects admission services; invoice totals equal the sum of lines minus discount; existing invoices are unchanged.
- [ ] UI flows: set a rate in Services and prices; admit with an accommodation; the running cost row updates; the owner edits the rate with a reason; the discharge summary matches the invoice line; the receipt shows the line; changing the day rule in settings affects only new admissions.
- [ ] Plan file fully ticked and marked complete; CLAUDE.md note updated.
- [ ] Stop after Stage 2C.
