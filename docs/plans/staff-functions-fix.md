# Staff functions fix — Champ Hospital

Status: IN PROGRESS (diagnosis complete, planning done)

Branch: main | User: Champion | Date: 2026-12-11

## Root cause and evidence

The owner reports "Reset password" fails with `Edge Function returned a non-2xx status code`, and the UI hides the real error.

**Investigation performed (no secrets printed, no passwords/tokens logged):**
- All three Edge Functions are deployed and reachable via direct `fetch` against the live Supabase instance:
  - `create-staff` → 201 `{"id": "..."}` with a valid owner bearer token
  - `toggle-staff-status` → 200 `{"success": true}`
  - `reset-staff-password` → 400 `User not found` (nonexistent userId) / 401 `{"code":"UNAUTHORIZED_NO_AUTH_HEADER","message":"Missing authorization header"}` without a session
- No `config.toml` exists in the repo; no `supabase` CLI is installed, so `supabase functions list` / `supabase functions serve` cannot be run. Deployed behavior was verified directly against the live instance instead.
- `supabase.functions.invoke` from a signed-in owner session succeeds for `reset-staff-password` (error: none) — the function logic itself works for well-formed requests.

**Confirmed true defects (root causes):**

1. **CORS / OPTIONS / error-format defect.** `reset-staff-password/index.ts` and `toggle-staff-status/index.ts` return plain-text bodies (`'Missing Auth header'`, `'Unauthorized'`, `'Forbidden'`, `'User not found'`) with **no CORS headers** on error responses and **no OPTIONS handling**. In a browser, a CORS preflight or an error response without CORS headers surfaces as the opaque `FunctionsHttpError: non-2xx status code` with an empty `context`. **This is the primary cause of the hidden real error.** (`create-staff/index.ts` already has `corsHeaders` and OPTIONS handling.)

2. **Uncaught exception → 500.** `reset-staff-password/index.ts` parses `const { userId, password } = await req.json();` **outside** any try/catch. A malformed or missing body throws an uncaught exception → raw 500 with no JSON error body and no CORS headers.

3. **Duplicate username returns 400 instead of 409.** `create-staff/index.ts` returns HTTP 400 for a taken username; spec requires 409.

4. **No shared auth helper.** Each function duplicates JWT verification (`supabaseClient.auth.getUser`) + profile + owner/is_active checks. No `supabase/functions/_shared` helper exists. No shared username→internal-email mapping (login inline-builds `${username}@staff.champhospital.internal`; create-staff builds the same string inline — they must stay in sync via one helper).

5. **No password policy validation.** Functions accept any password; spec requires ≥ 8 characters validated in the function (and UI).

6. **Deactivate/reactivate incomplete.** `toggle-staff-status` only flips `profiles.is_active`. Spec requires: deactivate also bans the auth user (no new session); reactivate removes the ban. Both idempotent. Owner must not be able to deactivate/change role of their own account.

7. **Inconsistent error shape.** Errors are plain text or raw `createError.message` instead of `{"error": "plain-language message"}` with correct statuses (200/400/401/403/404/409/500) and CORS headers on every response.

## Assumptions (recorded, not interviewed)

- `SEED_OWNER_USERNAME`/`RESET_OWNER_PASSWORD` in `.env` sign in as the owner (verified: sign-in succeeded with `RESET_OWNER_PASSWORD`).
- `SUPABASE_SERVICE_ROLE_KEY` is present in the deployed function env (verified: functions respond, service-role admin calls work).
- No `supabase` CLI available; verification is via direct `fetch` against the live instance plus a small node test script (run from outside the project dir, never from inside untrusted code).
- `verify_jwt` cannot be toggled without `config.toml`/CLI; the fix implements JWT verification inside a shared helper using the service-role client (`auth.getUser`), and documents that `verify_jwt = false` should be set at deploy time so the shared helper is the sole gatekeeper. Verified that a valid owner bearer token already reaches the functions, so the gateway is not rejecting valid tokens.
- Test users created for verification are deleted immediately after (auth.admin.deleteUser via service role). No secrets are printed or stored.

## Planned changes

### 1. New shared helper: `supabase/functions/_shared/mod.ts`
- `corsHeaders` constant
- `json(body, status)` — JSON + CORS headers on every response
- `log(fnName, status, code, requestId)` — logs function name, status, error code, request id only (never passwords/tokens/keys)
- `verifyOwner(request)` — verifies the caller JWT itself via service-role `auth.getUser`, loads profile, requires role `owner` && `is_active`; returns `{ userId }` or throws a typed `HttpError` (401/403)
- `usernameToEmail(username)` — shared `${username.toLowerCase()}@staff.champhospital.internal` mapping, used by all three functions and by login code
- `HttpError` class with `status` and `code`

### 2. `supabase/functions/create-staff/index.ts`
- Use shared helper (`verifyOwner`, `json`, `corsHeaders`, OPTIONS)
- Validate password ≥ 8 characters (400 otherwise)
- Duplicate username → 409 `{"error": "Username ... is already taken."}`
- All error bodies `{"error": "..."}`, correct statuses (200/400/401/403/404/409/500), CORS headers on all responses including errors
- Keep create-then-profile behavior; never log secrets

### 3. `supabase/functions/reset-staff-password/index.ts`
- Use shared helper; wrap `req.json()` in try/catch (no uncaught 500)
- Validate password ≥ 8 characters (400 otherwise)
- User not found → 404; wrong caller → 401/403
- Ban/unban not needed here (password reset only)

### 4. `supabase/functions/toggle-staff-status/index.ts`
- Use shared helper; OPTIONS + CORS on all responses
- Deactivate: `profiles.is_active = false` AND `auth.admin.updateUserById(id, { banned: true })` (or equivalent ban)
- Reactivate: `profiles.is_active = true` AND remove ban
- Idempotent; owner cannot deactivate/change role of their own account → 403
- Correct statuses and `{"error": "..."}` bodies

### 5. Login code: `src/features/auth/LoginPage.tsx`
- Use shared `usernameToEmail` mapping (keep identical message behavior: wrong username/password/deactivated all show "Incorrect username or password.")

### 6. Front end: `src/features/staff/StaffPage.tsx`
- Read real error body on failure (already has `extractEdgeFunctionError`; keep/extend it for `FunctionsHttpError.error.context`)
- Create staff + Reset password dialogs: "Generate password" (random 12 chars, no look-alikes) + Copy button; show password once after success with "This password will not be shown again."; never store in browser storage/console; clear on dialog close
- Deactivate/Reactivate: confirmation dialog, button disabled while pending, list updates without refresh, double-click guard (single in-flight request)
- Client-side password ≥ 8 validation matching the function

### 7. `docs/plans/staff-functions-fix.md` — this file (task checklist + status block, updated as work proceeds)

### 8. CLAUDE.md note
- Add: "Staff functions fix in progress, read docs/plans/staff-functions-fix.md first." → replace with "Staff functions fix complete" at the end.

## Task checklist

- [ ] Write plan file (docs/plans/staff-functions-fix.md) + CLAUDE.md note — DONE (this file)
- [x] Create `supabase/functions/_shared/mod.ts` with shared helper — DONE
- [ ] Rewrite `create-staff/index.ts` using shared helper — IN PROGRESS
- [ ] Rewrite `reset-staff-password/index.ts` using shared helper — IN PROGRESS
- [x] Rewrite `toggle-staff-status/index.ts` using shared helper — DONE
- [x] Update `LoginPage.tsx` to use shared username→email mapping — DONE
- [ ] Harden `StaffPage.tsx` (error body, generate/copy password dialogs, toggle confirm/double-click guard) — IN PROGRESS
- [ ] Add `config.toml` (if appropriate) documenting verify_jwt=false intent for staff functions
- [ ] Verify: owner create/reset/deactivate/reactivate/self-protection/409/400; nurse/doctor → 403; no secrets in output; deployed versions match code
- [ ] `npm run build`, `npm run lint`, `npm run check:secrets` (if script exists), typecheck
- [ ] Local git commit after each task; do not push; never commit .env/secrets
- [ ] Replace CLAUDE.md note with "Staff functions fix complete"

## Status block

| Area | Status |
|---|---|
| Diagnosis | Complete — root causes identified (CORS/OPTIONS on 2 functions, uncaught JSON parse, no 409, no shared helper, no password policy, incomplete deactivate/ban, inconsistent error shape) |
| Plan file | Written |
| Shared helper | Not started |
| create-staff | Not started |
| reset-staff-password | Not started |
| toggle-staff-status | Not started |
| LoginPage mapping | Not started |
| StaffPage hardening | Not started |
| Verification | Not started |
| Build/lint/secrets | Not started |
| Commits | Not started |
| CLAUDE.md note | "Staff functions fix in progress" |
