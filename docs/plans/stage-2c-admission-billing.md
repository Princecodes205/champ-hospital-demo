# Stage 2C — Admission Billing

Clinical workflow / hospital management system. React 19 + TypeScript + Vite frontend, Supabase backend (Auth, PostgreSQL, Realtime).

## Status block

| Field | Value |
|---|---|
| Current task | Stage 2C admission billing — plan written, ready to build |
| Last completed task | Stage 2B admission/discharge + full patient record implemented on disk |
| Next step | Build Task 1 (enum migration: day_count_rule + invoice item source 'admission') |
| Migrations applied to hosted Supabase | 0001–0011 yes; 0012–0014 disk only (Stage 4, NOT applied); 0016/0017 disk only (Stage 2B, NOT applied); Stage 2C migrations not yet written/applied |
| Seed run | seed-stage2.cjs yes (Stage 3); Stage 2B and Stage 4 additions not run (blocked on live DB) |
| Known issues | Live DB is behind disk migrations (0012–0017 not applied). Stage 2C will add more disk-only migrations; all must be applied via Supabase SQL editor before seed can run and before API-level verification. |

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

- [ ] **Task 1 — Migration 0018: enum types** (`day_count_rule`; invoice item source `admission`)
  - Create `day_count_rule` enum (`calendar_days`, `elapsed_24h`, `nights`) in its own statement (enum types must be created before use, own migration).
  - Add `'admission'` to the `invoice_items.source` CHECK constraint (recreate constraint).
  - `NOTIFY pgrst, 'reload schema';`
  - Disk only until applied to hosted DB.

- [ ] **Task 2 — Migration 0019: schema + backfill**
  - `services`: add `is_admission_fee BOOLEAN DEFAULT false NOT NULL`.
  - `hospital_settings`: add `day_count_rule day_count_rule NOT NULL DEFAULT 'calendar_days'`.
  - `visits`: add `admission_service_id UUID REFERENCES services(id)`, `admission_rate_naira INTEGER CHECK (admission_rate_naira > 0)`, `admission_day_rule day_count_rule`, `billable_days INTEGER DEFAULT 0`, `admission_charge_naira INTEGER DEFAULT 0 CHECK (admission_charge_naira >= 0)`.
  - New table `admission_rate_changes` (visit_id, old_rate_naira, new_rate_naira, reason, changed_by, changed_at) — RLS: owner read only, no DELETE policy.
  - Backfill: for visits currently `admitted`, set default admission service, its rate, current rule. Leave discharged visits and all existing invoices untouched.
  - `NOTIFY pgrst, 'reload schema';`

- [ ] **Task 3 — Functions and RLS**
  - `admission_charge(visit_id)` — callable by doctor/nurse/owner; returns accommodation name, rule label, billable days, rate, total (days × rate); uses `now()` while admitted, `discharged_at` afterwards.
  - `billable_days(admitted_at, end_at, rule)` — calendar_days / elapsed_24h / nights per spec (all min 1).
  - `override_admission_rate(visit_id, new_rate_naira, reason)` — OWNER ONLY, only while admitted, reason required; appends to `admission_rate_changes`.
  - Extend `complete_visit` for admitted visits: add ONE invoice line source `admission`, description `Admission - <accommodation>, N days`, quantity N, unit price = snapshot `admission_rate_naira`; idempotent (one invoice per visit); store `billable_days` and `admission_charge_naira` on the visit at discharge.
  - Extend `add_visit_charge` to reject admission services (`is_admission_fee = true`).
  - All SECURITY DEFINER, `SET search_path = public`, role checks via `get_my_role()`.
  - RLS on `admission_rate_changes` (owner SELECT only).
  - `NOTIFY pgrst, 'reload schema';`

- [ ] **Task 4 — Database verification script** `supabase/verify-stage2c.sql`
  - Assert enum types exist; new columns on visits/services/hospital_settings; `admission_rate_changes` table; `admission_charge`, `billable_days`, `override_admission_rate` functions exist and enforce roles; `add_visit_charge` rejects admission services; `complete_visit` adds exactly one admission line on discharge; RLS present on `admission_rate_changes`.

- [ ] **Task 5 — Seed** (fake only, idempotent)
  - 3 admission services: General ward, Private room, Observation bed — PLACEHOLDER daily rates in naira (comment: placeholder, not market data).
  - Currently admitted fake patients get an accommodation + frozen rate; one has a recorded rate override with a reason.
  - Two new discharged admissions whose invoices include an admission line with consistent totals. Dates relative to seed run.
  - Idempotent (safe to re-run). Blocked until migrations applied to live DB.

- [ ] **Task 6 — Data hooks**
  - `useAdmissionCharge(visitId)` — calls `admission_charge` RPC; returns days/rate/total.
  - `useOverrideAdmissionRate(visitId)` — calls `override_admission_rate`; owner only.
  - Update `useVisit`/`useVisitCharges` as needed so the pinned admission row and discharge summary read live data.

- [ ] **Task 7 — Screens**
  - Services & Prices: add "Admission (charged per day)" checkbox on add/edit; admission services show a tag in the list; excluded from the visit Charges picker.
  - Hospital Settings: owner-only `day_count_rule` select with plain labels ("Calendar days…", "24-hour periods…", "Nights…").
  - Admit dialog: required "Accommodation" select listing active admission services with daily rate; keep ward/reason text.
  - Admitted visit page: pinned read-only running cost row ("Admission - General ward, Day N x rate = amount so far") from `admission_charge()`; visible to doctor/nurse/owner; not stored in `visit_charges`.
  - Owner "Edit rate" on the pinned row: dialog (new daily rate > 0, required reason); calls `override_admission_rate`.
  - "Discharge and complete visit" dialog: summary from `admission_charge()` (admitted at, discharge now, rule, billable days, rate, total); invoice line matches exactly.
  - Invoice page + receipt: show the admission line like any other (source 'admission').
  - Discharge summary dialog: use ux-designer skill; pinned row + edit-rate dialog: frontend-design/impeccable skills.

- [ ] **Task 8 — Docs**
  - Update CLAUDE.md: add admission billing business rules; replace known-limit sentence about adding bed days as a service.
  - Update README if needed.
  - Mark plan file complete.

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
