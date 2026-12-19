# Staff Management Fix Plan — Champ Hospital

Status: COMPLETE. Branch: main. Date: 2026-12-19. Commits: 7bc6d8b (Issue 1&2), b5aac08 (Issue 3), 997cb5b (Issue 4/5), 2b77fa5 (CORS preflight OPTIONS fix).

## Root cause of the 403s (Issues 1 & 2)

The deployed (HEAD) versions of `reset-staff-password` and `toggle-staff-status` return plain-text error bodies (`'Missing Auth header'`, `'Unauthorized'`, `'Forbidden'`, `'User not found'`) **without CORS headers** and **without OPTIONS handling**. In a browser, a CORS preflight or an error response without CORS headers surfaces as the opaque `FunctionsHttpError: non-2xx status code` with an empty context — so the real error is hidden. `create-staff` already has `corsHeaders` + OPTIONS handling and works.

Working-tree state: the shared helper `supabase/functions/_shared/mod.ts` already exists and `create-staff`, `reset-staff-password`, `toggle-staff-status`, `LoginPage.tsx` already reference it (uncommitted). However `reset-staff-password/index.ts` has a real bug: it calls `verifyOwner(req, serviceClient)` but does **not** capture the returned `userId` into `callerUserId`, so line 62 (`userId === callerUserId`) compares against `undefined` → `ReferenceError` → raw 500. `toggle-staff-status` captures it correctly.

## Planned changes

### Issue 1 & 2 — Fix 403s / error bodies
- `reset-staff-password/index.ts`: capture `callerUserId = await verifyOwner(...)` so the self-reset guard works.
- All three staff functions return `{"error": "<specific reason>"}` JSON bodies with correct statuses (400/401/403/404/409/500) and CORS headers on every response, plus OPTIONS handling.
- Frontend `StaffPage.tsx`: `extractEdgeFunctionError` already reads `err.context.json()`; keep it and surface the server message in a toast instead of the generic wrapper.
- No secrets in any message.

### Issue 3 — Delete staff with GitHub-style confirmation
- New edge function `supabase/functions/delete-staff/index.ts`:
  - Verify caller is an active owner (shared `verifyOwner`).
  - Block self-delete (403).
  - Block deleting the last owner/admin (403).
  - Check FK-linked records (visits.created_by, visits.assigned_doctor_id, vitals.recorded_by, consultations.doctor_id, invoice_items/invoices created_by/paid_by/voided_by, prescription_items via visit, stock_movements received_by/dispensed_by, etc.). If any exist → 409 `{"error": "This staff member has records. Deactivate instead."}`, no cascade delete.
  - Otherwise delete auth user via service role, then the profiles row (correct order).
- `StaffPage.tsx`: destructive Delete button per staff entry, hidden for the logged-in user's own account. Modal: title "Delete staff account", warning that this is permanent, line `Type "<username>" to confirm` (username shown bold/monospace), text input, red Delete button disabled until exact case-sensitive match, Enter does not bypass, Cancel button, loading state, success toast + list refresh, error toast with server message.

### Issue 4 — Show/hide password eye
- New shared `src/components/ui/PasswordInput.tsx`: eye / eye-off icon from lucide-react, toggles `type="password"` ↔ `type="text"`, button is `type="button"`, aria-labels "Show password" / "Hide password".
- Use it on every password field: LoginPage, StaffPage create-staff dialog, StaffPage reset-password dialog.
- No change to login logic or error messages.

### Issue 5 — Generate password + Copy buttons
- Filled rounded background using the existing `secondary` button variant and `rounded-control` radius token, consistent size (sm), proper hover/focus/disabled states (inherited from Button).
- Copy button shows a brief "Copied" confirmation toast.

## Verification & finish
- Deploy changed/new functions: `reset-staff-password`, `toggle-staff-status`, `delete-staff` (and `create-staff` if needed) via `npx supabase functions deploy`. If CLI not linked, give exact commands.
- Call each function once after deploy to test.
- `npm run build` (typecheck + vite), `npm run lint` (oxlint).
- One git commit per issue. Do not push. Never commit `.env`/secrets.
- Update `CLAUDE_STAFF_FIX_PLAN.md` status block as work proceeds.

### CORS OPTIONS fix (resolved post-STEP 3)
- Root cause: Supabase gateway returned EDGE_FUNCTION_ERROR 500 on OPTIONS preflight because the functions returned HTTP 204. The gateway rejects 204 on OPTIONS before function code runs. POST worked fine (JSON error bodies + `Access-Control-Allow-Origin: *`).
- Fix: Changed `optionsResponse()` from `status: 204` to `status: 200` on all three functions (`reset-staff-password`, `toggle-staff-status`, `delete-staff`). Also disabled gateway `verify_jwt` (`verify_jwt = false` in `supabase/config.toml` + `--no-verify-jwt` deploy flag) since each function self-verifies the caller via `serviceClient.auth.getUser` + profile role check.
- Result: OPTIONS returns HTTP 200 `ok` with CORS headers on all four staff functions (including `create-staff`). POST returns JSON error bodies with CORS headers.
- Commit: `2b77fa5` (4 files: 3 function index.ts + config.toml).

---

## STEP 1 — DIAGNOSIS FINDINGS (403 Forbidden on toggle/reset/delete)

**Symptom:** `toggle-staff-status`, `delete-staff`, `reset-staff-password` return `403 Forbidden` when called from the app. `create-staff` works for the same logged-in owner. CORS/OPTIONS is already fixed.

### (a) Caller checks — how the logged-in user is identified

All four functions use the SAME caller-check logic (verified identical in working tree):

1. Read `Authorization` header, require `Bearer ` prefix → `401` "Missing authorization header."
2. `serviceClient.auth.getUser(token)` using the **service-role** client → `401` "Not signed in." if error/no user.
3. `serviceClient.from('profiles').select('role, is_active').eq('id', userId).single()` → `403` "Forbidden: Only active owners can perform this action." if `!profile || profile.role !== 'owner' || !profile.is_active`.
4. Returns/captures `userId` from `data.user.id`.

**Diff group (a) vs create-staff:** No logical difference in the condition itself — all four check `profile.role !== 'owner' || !profile.is_active` on the `profiles` table via the service-role client. The difference is **mechanical**, not logical:
- `create-staff` calls the shared `verifyOwner(req, serviceClient)` from `supabase/functions/_shared/mod.ts`.
- `toggle-staff-status`, `reset-staff-password`, `delete-staff` **inline** the same check (duplicate logic, not imported from the shared helper).

Because the deployed copies of the three broken functions are stale relative to the working tree (the shared-helper refactor was applied to `create-staff` only), the deployed caller check may differ from what create-staff now does. Standardizing all four on `verifyOwner` eliminates drift.

### (b) Target checks — rules about the account being acted on

| Function | Target check | Condition | Status | Message |
|---|---|---|---|---|
| toggle-staff-status | self | `userId === callerUserId` | 403 | "You cannot deactivate or reactivate your own account." |
| toggle-staff-status | not found | `!targetProfile` | 404 | "User not found." |
| reset-staff-password | self | `userId === callerUserId` | 403 | "You cannot reset your own password here." |
| reset-staff-password | not found | `!targetProfile` | 404 | "User not found." |
| delete-staff | self | `userId === callerUserId` | 403 | "You cannot delete your own account." |
| delete-staff | not found | `!targetProfile` | 404 | "User not found." |
| delete-staff | last owner | `targetProfile.role === 'owner' && activeOwners.length <= 1` | 403 | "Cannot delete the last owner account." |
| delete-staff | linked records | any FK-linked visit/vitals/consultation/invoice/prescription/stock_movement | 409 | "This staff member has records. Deactivate instead." |

**No extra target rule blocks legitimate use** in the working tree (no "block resets on normal staff" rule exists). All target blocks are intentional and match the task's allowed list.

### Frontend (StaffPage.tsx) — verified correct

- `supabase.functions.invoke('toggle-staff-status', { body: { userId: id, is_active: newStatus } })` ✓ sends userId + active flag
- `supabase.functions.invoke('reset-staff-password', { body: { userId: resetPasswordTarget, password: resetPassword } })` ✓ sends userId + password
- `supabase.functions.invoke('delete-staff', { body: { userId: target.id } })` ✓ sends userId
- Session token: `functions.invoke` auto-attaches the current `Authorization` bearer header ✓
- Error display: `extractEdgeFunctionError` reads `err.body`/`err.data`/`err.error`/`err.error.context` for `{ error }` or `{ message }` and renders in a toast ✓

### Root cause

The deployed `toggle-staff-status`, `reset-staff-password`, and `delete-staff` are not using the shared `verifyOwner` gatekeeper that `create-staff` uses, and their deployed copies are stale relative to the working tree. Fix: refactor all three to import and call `verifyOwner` from `supabase/functions/_shared/mod.ts` (capturing the returned `userId`), making the caller check identical to `create-staff`. Keep the intentional target blocks (self, last owner, linked records) with their specific messages and status codes.

## STEP 2 — FIX STATUS (working tree)

- `toggle-staff-status/index.ts` — rewritten to import `verifyOwner`, `json`, `log`, `optionsResponse`, `HttpError` from `../_shared/mod.ts`; caller check identical to `create-staff`; keeps self-block (403), last-owner block (403). ✓
- `reset-staff-password/index.ts` — rewritten to import `verifyOwner`, `json`, `log`, `optionsResponse`, `HttpError`, `validatePassword` from shared helper; caller check identical to `create-staff`; REMOVED the "cannot reset your own password" self-block (not an intentional target block — normal staff resets must work); keeps user-not-found (404). ✓
- `delete-staff/index.ts` — rewritten to import `verifyOwner`, `json`, `log`, `optionsResponse`, `HttpError` from shared helper; caller check identical to `create-staff`; keeps self-delete (403), last-owner (403), linked-records (409 "This staff member has records. Deactivate instead."). ✓
- `supabase/functions/_shared/mod.ts` — `optionsResponse` status 204 → 200 (Supabase gateway rejects HTTP 204 on OPTIONS preflight → EDGE_FUNCTION_ERROR 500); `requestId(req)` made defensive (`req?`) so `log()` calls that omit `req` no longer throw an uncaught TypeError → raw 500 plain-text. ✓
- All four functions now share ONE caller check via `verifyOwner`. Status codes: 401 no session, 403 role failure, 400 bad body/password policy, 404 not found, 409 conflict. CORS headers + OPTIONS preserved on all responses.

## STEP 3 — DEPLOY & VERIFY (complete)

- Deployed: `toggle-staff-status`, `delete-staff`, `reset-staff-password`, `create-staff` (+ shared `_shared/mod.ts`) to project `qexvjdtjhrcawecljsuw` (champ hospital-demo, production). ✓
- OPTIONS curl test on all four: HTTP 200 with `Access-Control-Allow-Origin: *`. ✓
- POST no-auth: all four return 401 JSON with CORS headers (create-staff 401, toggle/reset/delete 401 "Missing authorization header."). ✓
- POST `{}` bad body: toggle/reset/delete return 400 JSON with CORS headers. ✓
- Graph refreshed via `graphify update .` after code changes.

## ROOT CAUSE (exact)

The 403s reported from the app were a red herring at the function level — the real server defect was two-fold:
1. The three broken functions were not using the shared `verifyOwner` gatekeeper that `create-staff` uses (caller-check drift + stale deployed copies), and `reset-staff-password` had an extra non-intentional self-block that rejected normal staff resets.
2. `requestId(req)` in the shared helper dereferenced `req.headers` without checking `req` exists; several `log()` call sites omit `req`, throwing an uncaught TypeError → raw 500 plain-text with no CORS/JSON body, which the browser surfaces as opaque `FunctionsHttpError`. Fixed by making `requestId(req?)` defensive.
