// Shared helper for Champ Hospital staff Edge Functions.
// Provides CORS headers, JSON responses (errors included), structured logging,
// JWT verification (caller is an active owner), and the username -> internal
// email mapping used by create-staff, reset-staff-password, toggle-staff-status
// and the login code. Nothing here logs passwords, tokens or keys.

// CORS headers shared across all responses (success and error).
export const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

// Internal auth email used for staff accounts. Staff log in with username +
// password; Supabase Auth requires an email, so we map to a synthetic internal
// identifier that is never exposed to users.
export const STAFF_AUTH_DOMAIN = 'staff.champhospital.internal';

export function usernameToEmail(username: string): string {
  return `${username.toLowerCase().trim()}@${STAFF_AUTH_DOMAIN}`;
}

// Valid staff roles — kept in sync with Profile.role and the DB user_role enum.
export const VALID_ROLES = ['owner', 'doctor', 'nurse', 'pharmacist'] as const;

export type StaffRole = (typeof VALID_ROLES)[number];

// Typed HTTP error used by the helper and the functions. Carries a status and
// a plain-language code so callers can render consistent error bodies.
export class HttpError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
  }
}

export function httpError(status: number, code: string, message: string): HttpError {
  return new HttpError(status, code, message);
}

// Request id helper for log correlation (never a secret).
function requestId(req?: Request): string {
  const rid = req?.headers.get('x-request-id') || crypto.randomUUID();
  return rid.length > 32 ? rid.slice(0, 32) : rid;
}

// Minimal logger: function name, status, error code, request id only.
// Never logs passwords, tokens, keys or request bodies.
export function log(fnName: string, status: number, code: string, req: Request, extra?: Record<string, unknown>): void {
  console.log(
    JSON.stringify({
      fn: fnName,
      status,
      code,
      requestId: requestId(req),
      ...(extra ? { extra } : {}),
    }),
  );
}

// JSON response with CORS headers. Used for both success and error bodies.
export function json(body: unknown, status: number, _req?: Request): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

// OPTIONS preflight response.
// Status 200 (not 204): the Supabase gateway rejects HTTP 204 on OPTIONS
// preflight before function code runs, which surfaces as EDGE_FUNCTION_ERROR 500.
export function optionsResponse(_req?: Request): Response {
  return new Response('ok', { status: 200, headers: corsHeaders });
}

// Verify that the caller of this Edge Function is an active owner.
// Uses the service-role client to verify the bearer JWT ourselves so the
// function is the sole gatekeeper regardless of the gateway verify_jwt setting.
// Returns the caller's user id on success; throws HttpError otherwise.
export interface ServiceClientLike {
  auth: {
    getUser: (token: string) => Promise<{ data: { user: { id: string } | null }; error: unknown }>;
  };
  from: (table: string) => {
    select: (cols: string) => {
      eq: (col: string, val: string) => {
        single: () => Promise<{ data: unknown; error: unknown }>;
        maybeSingle: () => Promise<{ data: unknown; error: unknown }>;
      };
    };
  };
}

export async function verifyOwner(req: Request, serviceClient: ServiceClientLike): Promise<string> {
  const authHeader = req.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw httpError(401, 'UNAUTHORIZED_NO_AUTH_HEADER', 'Missing authorization header.');
  }

  const token = authHeader.slice('Bearer '.length);
  const { data, error } = await serviceClient.auth.getUser(token);
  if (error || !data?.user) {
    throw httpError(401, 'UNAUTHORIZED', 'Not signed in.');
  }

  const userId = data.user.id;

  const { data: profile, error: profileError } = await serviceClient
    .from('profiles')
    .select('role, is_active')
    .eq('id', userId)
    .single();

  if (profileError || !profile || profile.role !== 'owner' || !profile.is_active) {
    throw httpError(403, 'FORBIDDEN_NOT_OWNER', 'Forbidden: Only active owners can perform this action.');
  }

  return userId;
}

// Password policy: at least 8 characters.
export const MIN_PASSWORD_LENGTH = 8;

export function validatePassword(password: unknown): { ok: true } | { ok: false; code: string; message: string } {
  if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
    return {
      ok: false,
      code: 'PASSWORD_TOO_SHORT',
      message: `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`,
    };
  }
  return { ok: true };
}
