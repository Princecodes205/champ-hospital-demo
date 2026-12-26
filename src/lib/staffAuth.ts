// Shared staff auth helpers used by the frontend login code and the staff
// Edge Functions (supabase/functions/_shared/mod.ts mirrors this mapping).
//
// Staff log in with username + password. Supabase Auth requires an email, so we
// map to a synthetic internal identifier that is never exposed to users.
// Keep this in sync with usernameToEmail() in supabase/functions/_shared/mod.ts.

export const STAFF_AUTH_DOMAIN = 'staff.champhospital.internal';

export function usernameToEmail(username: string): string {
  return `${username.toLowerCase().trim()}@${STAFF_AUTH_DOMAIN}`;
}
