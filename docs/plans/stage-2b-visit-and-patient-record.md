# Stage 2B — Visit Workflow, Admission and Full Patient Record

## Status block

| Field | Value |
|---|---|
| Current task | Stage 2B — plan written, STEP 1 done (STEP 2 pending: CLAUDE.md note + commit) |
| Last completed task | Investigation complete (no code changes yet for Stage 2B) |
| Next step | Add CLAUDE.md note "Stage 2B in progress", commit plan + CLAUDE.md locally, then STEP 3 build task by task |
| Migrations applied to hosted Supabase | 0001–0011 yes; 0012–0014 disk only (NOT applied to live DB) — same constraint as Stage 4 |
| Seed run | seed-stage2.cjs yes (Stage 3); seed-stage4.cjs written, NOT run |
| Secrets check | `check-secrets.sh` must pass before commit; no .env, no service role keys |
| Build status | Build + lint pass at end of Stage 4 (bug-fix work complete) |

## Scope

Admission and discharge of completed visits, plus the full patient record (past medical history) carried across visits.

- **In scope:**
  - `admitted` visit status (new enum value between `in_consultation` and `completed`).
  - Admission/discharge actions: admit (doctor/owner), discharge (doctor/owner).
  - `admitted_at`, `discharged_at`, `ward` fields on visits; admission timestamp in Africa/Lagos, 12-hour format on admission/discharge screens.
  - `past_medical_history` on patients (free text), editable on patient profile, carried forward to every new visit for that patient.
  - QueuePage gets an "Admitted" group/filter so admitted visits are visible separately from active/waiting visits.
  - VisitPage admission/discharge UI gated by role (doctor/owner only).
  - Realtime invalidation so the queue and visit page refresh on admit/discharge.
  - Seed data includes admitted/discharged visits and patients with past medical history.
  - Build + lint + check-secrets pass; graph updated.

- **Out of scope (explicitly):**
  - No part payments / partial amounts / outstanding balances — Stage 3 single-payment rule preserved.
  - No invoice changes beyond what admission/discharge already imply (a completed visit already has an invoice).
  - No new screens beyond the admission/discharge UI on VisitPage and the Admitted group on QueuePage.
  - No pharmacist/nurse admission abilities.
  - No deletion of batches/movements/dispensations (unchanged from Stage 4).

## What already exists (extended by this stage)

- `supabase/migrations/0002_patients_visits.sql` — `visit_status` enum (`waiting_triage`, `waiting_doctor`, `in_consultation`, `completed`, `cancelled`); `patients` table (no `past_medical_history` yet); `visits` table (no `admitted_at`/`discharged_at`/`ward` yet); `vitals`, `consultations`, `prescription_items`; RLS policies.
- `supabase/migrations/0012_add_pharmacist_role.sql` — `pharmacist` added to `user_role` enum.
- `supabase/migrations/0013_pharmacy_stock.sql` — `visits.payment_status`, `drugs.reorder_level`, stock tables.
- `supabase/migrations/0014_pharmacy_functions.sql` — `complete_visit` (sets `payment_status='unpaid'`), `record_payment`, `reverse_payment`, `void_invoice`, `dispense_item`, `pharmacy_queue()`.
- `supabase/migrations/0015_fix_prescription_persistence.sql` — `complete_visit` accepts double-encoded JSON; `save_prescriptions_draft` fixed.
- `src/features/visits/types.ts` — `visitStatusEnum` (no `admitted`), `Visit` interface (no `admitted_at`/`discharged_at`/`ward`).
- `src/features/visits/VisitPage.tsx` — full visit detail: vitals, consultation, prescriptions, charges, complete visit, role-gated sections via inline CSS.
- `src/features/visits/useVisit.ts` — `completeVisit` calls `complete_visit` RPC; `saveVitals`, `beginConsultation`, `cancelVisit`.
- `src/features/visits/QueuePage.tsx` — clinical queue with Today/Yesterday/Custom date filter; status badges; no Admitted group.
- `src/features/visits/useVisitQueue.ts` — `['visits', 'queue']` key, selects `*, patients(*)`, orders by `created_at` asc.
- `src/features/patients/types.ts` — `patientSchema`/`Patient` (no `past_medical_history`).
- `src/features/patients/PatientProfile.tsx` — patient detail with demographics, next of kin, visit history, allergy alert.
- `src/features/patients/RegisterPatient.tsx` — patient registration dialog (unique phone + name check, patient_number PT-000001 style).
- `src/features/patients/PatientsList.tsx` — search + list.
- `src/lib/supabase.ts` — `Profile` type (`role: 'owner' | 'doctor' | 'nurse' | 'pharmacist'`), `get_my_role()` helper.
- `src/lib/realtime.tsx` — single RealtimeProvider channel; visits/invoices/payments/prescription_items/etc. subscriptions with debounced invalidation.
- `src/components/ui/*` — Button, Input, Table, Badge, Dialog, Toast, Skeleton, EmptyState, LoadingSpinner.
- `App.tsx` — route guards by role; `/queue`, `/visit`, `/patient-profile` routes.
- `supabase/seed/seed.ts` (auth profiles) and `seed-stage2.cjs` (drugs, patients, visits, invoices, payments).

## Tasks (build order)

- [ ] **Task 1 — Migration 0016: admission fields + `admitted` status + `past_medical_history`**
  - `ALTER TYPE visit_status ADD VALUE 'admitted';` (own migration, like 0012 — enum value cannot be added in same transaction as usage).
  - `ALTER TABLE visits ADD COLUMN admitted_at TIMESTAMPTZ;`
  - `ALTER TABLE visits ADD COLUMN discharged_at TIMESTAMPTZ;`
  - `ALTER TABLE visits ADD COLUMN ward TEXT;`
  - `ALTER TABLE patients ADD COLUMN past_medical_history TEXT;`
  - RLS: no new policies needed (visits/patients already readable by relevant roles; admit/discharge writes go through SECURITY DEFINER functions).
  - `NOTIFY pgrst, 'reload schema';`
  - Apply via Supabase SQL editor (hosted DB) — disk only until applied.

- [ ] **Task 2 — Migration 0017: admit/discharge RPC functions**
  - `admit_visit(p_visit_id UUID, p_ward TEXT, p_user_id UUID)` — doctor/owner only; rejects if visit not `completed` or already admitted; sets `status='admitted'`, `admitted_at=now()`, `ward=p_ward`.
  - `discharge_visit(p_visit_id UUID, p_user_id UUID)` — doctor/owner only; rejects if visit not `admitted`; sets `status='completed'`, `discharged_at=now()`.
  - Both SECURITY DEFINER, `SET search_path = public`, role check via `get_my_role()`.
  - `NOTIFY pgrst, 'reload schema';`

- [ ] **Task 3 — TS types**
  - `src/features/visits/types.ts`: add `'admitted'` to `visitStatusEnum`; add `admitted_at`, `discharged_at`, `ward` to `Visit` interface.
  - `src/features/patients/types.ts`: add `past_medical_history?: string` to `patientSchema` and `Patient`.
  - `src/lib/supabase.ts`: `Profile.role` already includes `pharmacist` — no change needed.
  - Build + lint pass.

- [ ] **Task 4 — Data hooks**
  - `src/features/visits/useVisit.ts`: add `admitVisit` and `dischargeVisit` mutations calling `admit_visit`/`discharge_visit` RPCs; invalidate `['visit', visitId]`, `['visits', 'queue']` on success.
  - Build + lint pass.

- [ ] **Task 5 — Screens: admission/discharge on VisitPage**
  - Add Admit/Discharge action buttons on VisitPage, gated to doctor/owner roles (visible only for doctor/owner; hidden/disabled otherwise).
  - Admit: dialog with ward input (required), Africa/Lagos timestamp, 12-hour format display.
  - Discharge: confirm dialog, Africa/Lagos timestamp, 12-hour format display.
  - Show admitted/discharged status badges and timestamps on the visit page.
  - No AI-looking UI; Inter only; `#5500FF` used sparingly; tokens only.
  - Build + lint pass.

- [ ] **Task 6 — Screens: QueuePage "Admitted" group/filter**
  - Add "Admitted" status to queue (admitted visits grouped/shown separately, or an admitted filter chip).
  - Admitted visits still orderable by `created_at` asc like other statuses.
  - Build + lint pass.

- [ ] **Task 7 — Screens: PatientProfile past medical history**
  - Add `past_medical_history` section to PatientProfile (editable by doctor/owner; read-only for others).
  - Carry `past_medical_history` into new visits (displayed on VisitPage consultation context, not stored per-visit).
  - Build + lint pass.

- [ ] **Task 8 — Realtime: admit/discharge refresh queue + visit page**
  - `src/lib/realtime.tsx`: visits table subscription already invalidates `['visits', 'queue']` on any visits change — verify admit/discharge flows through it (they update `visits` row, so covered).
  - VisitPage `useRealtimeResource('visits', ...)` already subscribes per-visit — verify it picks up admit/discharge (it does, via `id=eq.<id>`).
  - No new code needed unless verification shows a gap.

- [ ] **Task 9 — Seed data**
  - `seed-stage2.cjs`: add patients with `past_medical_history`; add visits with `status='admitted'` and `discharged_at` set; keep all seed data fake (no real data).
  - Idempotent (safe to re-run).
  - Blocked until migrations 0016/0017 applied to live DB.

- [ ] **Task 10 — Verification script**
  - `supabase/verify-stage2b.sql`: assert `admitted` enum value exists; `admitted_at`/`discharged_at`/`ward` on visits; `past_medical_history` on patients; admit/discharge functions exist and enforce roles; `reverse_payment` still rejected after dispensing (unchanged).

- [ ] **Task 11 — Docs**
  - Update CLAUDE.md: add admission/discharge business rules section (referencing Stage 2B).
  - Update plan file `docs/plans/stage-2b-visit-and-patient-record.md` to fully ticked + marked complete.

- [ ] **Task 12 — Final verification**
  - `npm run build` (typecheck + vite build) PASS.
  - `npm run lint` (oxlint) PASS.
  - `check-secrets.sh` PASS (no secrets committed).
  - `graphify update .` to keep graph current.
  - Report: build + lint + secrets status.

## Assumptions and risks

1. **`admitted` sits between `in_consultation` and `completed`** in the status lifecycle: `waiting_triage → waiting_doctor → in_consultation → admitted → completed(discharged) | cancelled`. A visit must be `completed` before it can be admitted; discharging returns it to `completed`. This matches "admission after treatment decision" clinical flow.
2. **Admission does not create a new invoice.** The visit's invoice was already created at `complete_visit` time; admission is a clinical status change only. No part payments introduced.
3. **`past_medical_history` is patient-level, not visit-level.** Stored once on `patients`, shown on every visit for that patient. New visits don't snapshot it (carried by reference via patient_id).
4. **Africa/Lagos time, 12-hour format** for admission/discharge timestamps displayed on screens. Stored as `timestamptz` (UTC) in DB; formatted in UI.
5. **No supabase CLI.** Migrations 0016/0017 applied via Supabase SQL editor (hosted project), same as Stage 3/4.
6. **No secrets:** never commit `.env`; no service role keys in source; run `check-secrets.sh` before committing.
7. **RLS least privilege:** doctor/owner can admit/discharge; nurse/pharmacist cannot; pharmacist cannot read consultations/vitals/invoices (unchanged from Stage 4).
8. **Build dependency:** migrations are disk-only until applied to hosted DB; seed and E2E admit/discharge testing blocked until then.

## DONE MEANS

- [ ] Migration 0016 (`admitted` status, `admitted_at`/`discharged_at`/`ward`, `past_medical_history`) written and applied to hosted Supabase.
- [ ] Migration 0017 (`admit_visit`, `discharge_visit` RPCs, role-guarded) written and applied.
- [ ] TS types updated (`visitStatusEnum` + `admitted`, `Visit` fields, `Patient.past_medical_history`).
- [ ] `useVisit.ts` `admitVisit`/`dischargeVisit` mutations added.
- [ ] VisitPage admit/discharge UI (doctor/owner gated, Africa/Lagos 12-hour timestamps).
- [ ] QueuePage "Admitted" group/filter added.
- [ ] PatientProfile past medical history section added.
- [ ] Seed data includes admitted/discharged visits + patients with past medical history (run after migrations applied).
- [ ] Verification script `supabase/verify-stage2b.sql` written.
- [ ] `npm run build` PASS, `npm run lint` PASS, `check-secrets.sh` PASS.
- [ ] `graphify update .` run.
- [ ] CLAUDE.md updated with admission/discharge business rules.
- [ ] Plan file fully ticked and marked complete; CLAUDE.md note replaced with "Stage 2B complete".
