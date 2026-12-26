// @ts-ignore - Edge Function runs in Deno, esm.sh import resolved at deploy time
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  json,
  log,
  optionsResponse,
  verifyOwner,
  usernameToEmail,
  validatePassword,
  HttpError,
} from '../_shared/mod.ts';

const VALID_ROLES = ['owner', 'doctor', 'nurse', 'pharmacist'] as const;

Deno.serve(async (req) => {
  const fn = 'create-staff';

  // Handle CORS preflight.
  if (req.method === 'OPTIONS') {
    return optionsResponse(req);
  }
  if (req.method !== 'POST') {
    log(fn, 405, 'METHOD_NOT_ALLOWED');
    return json({ error: 'Method not allowed.' }, 405);
  }

  let body: { username?: string; password?: string; full_name?: string; role?: string };
  try {
    body = await req.json();
  } catch {
    log(fn, 400, 'INVALID_REQUEST_BODY');
    return json({ error: 'Invalid request body.' }, 400);
  }

  const { username, password, full_name, role } = body;

  if (!username || !password || !full_name) {
    log(fn, 400, 'MISSING_REQUIRED_FIELDS');
    return json({ error: 'Username, password and full name are required.' }, 400);
  }
  if (!role || !VALID_ROLES.includes(role as any)) {
    log(fn, 400, 'INVALID_ROLE', req, { role });
    return json({ error: `Invalid role. Must be one of: ${VALID_ROLES.join(', ')}.` }, 400);
  }

  const passwordCheck = validatePassword(password);
  if (!passwordCheck.ok) {
    log(fn, 400, passwordCheck.code);
    return json({ error: passwordCheck.message }, 400);
  }

  // Verify the caller is an active owner (shared helper, sole gatekeeper).
  const serviceClient = createClient(
    // @ts-ignore - Deno env available at Edge Function runtime
    Deno.env.get('SUPABASE_URL') || '',
    // @ts-ignore
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''
  );
  try {
    await verifyOwner(req, serviceClient);
  } catch (err) {
    if (err instanceof HttpError) {
      log(fn, err.status, err.code);
      return json({ error: err.message }, err.status);
    }
    log(fn, 500, 'OWNER_CHECK_FAILED');
    return json({ error: 'Owner check failed.' }, 500);
  }

  const normalizedUsername = username.toLowerCase();

  // Step 1: Check if username already exists in profiles (authoritative check).
  const { data: existingProfile, error: profileLookupError } = await serviceClient
    .from('profiles')
    .select('id, username')
    .eq('username', normalizedUsername)
    .maybeSingle();

  if (profileLookupError) {
    log(fn, 500, 'USERNAME_LOOKUP_FAILED');
    return json({ error: 'Username availability check failed.' }, 500);
  }
  if (existingProfile) {
    log(fn, 409, 'USERNAME_TAKEN', req, { username: normalizedUsername });
    return json({ error: `Username '${username}' is already taken.` }, 409);
  }

  // Supabase Auth requires an email, but staff use username + password only.
  // Generate an internal synthetic identifier (not exposed to users).
  const internalAuthId = usernameToEmail(normalizedUsername);

  // Step 2: Find any existing auth user with this synthetic email.
  let authUser: { user: { id: string } } | null = null;
  try {
    const { data: allUsers, error: listError } = await serviceClient.auth.admin.listUsers();
    if (listError) {
      log(fn, 500, 'USER_LIST_FAILED');
      return json({ error: 'Username availability check failed.' }, 500);
    }

    const existingAuthUser = allUsers?.users?.find(
      (u: any) => u.email === internalAuthId,
    );

    if (existingAuthUser) {
      log(fn, 409, 'USERNAME_TAKEN', req, { username: normalizedUsername });
      return json({ error: `Username '${username}' is already taken.` }, 409);
    }

    const { data, error: createError } = await serviceClient.auth.admin.createUser({
      email: internalAuthId,
      password,
      email_confirm: true,
      user_metadata: { username: normalizedUsername },
    });
    if (createError) {
      const code = String(createError?.code || '');
      const status = Number(createError?.status || 0);
      const msg = String(createError?.message || '');

      // Supabase's weak_password error carries a structured "reasons" list.
      if (code === 'weak_password') {
        const reasons = Array.isArray(createError?.reasons) ? createError.reasons : [];
        log(fn, 400, 'WEAK_PASSWORD', req, { username: normalizedUsername, code, status, reasonsCount: reasons.length });
        return json(
          {
            error: buildWeakPasswordMessage(reasons),
            code: 'weak_password',
            reasons,
          },
          400,
        );
      }

      if (msg.includes('already exists') || msg.includes('duplicate')) {
        log(fn, 409, 'USERNAME_TAKEN', req, { username: normalizedUsername, code, status });
        return json({ error: `Username '${username}' is already taken.` }, 409);
      }
      log(fn, 400, 'CREATE_AUTH_USER_FAILED', req, { code, status });
      return json({ error: msg || 'Auth user creation failed.' }, 400);
    }
    if (!data?.user) {
      log(fn, 500, 'CREATE_AUTH_USER_NO_USER');
      return json({ error: 'Auth user creation returned no user.' }, 500);
    }
    authUser = data;
    log(fn, 201, 'AUTH_USER_CREATED', req, { userId: data.user.id });
  } catch (_err) {
    log(fn, 500, 'AUTH_SERVICE_ERROR');
    return json({ error: 'Auth service error.' }, 500);
  }

  if (!authUser) {
    log(fn, 500, 'AUTH_USER_MISSING');
    return json({ error: 'Auth user creation failed.' }, 500);
  }

  const { error: profileError } = await serviceClient
    .from('profiles')
    .upsert(
      {
        id: authUser.user.id,
        username: normalizedUsername,
        full_name,
        role,
      },
      { onConflict: 'id' },
    );

  if (profileError) {
    log(fn, 400, 'PROFILE_UPSERT_FAILED');
    await serviceClient.auth.admin.deleteUser(authUser.user.id).catch(() => {
      /* ignore cleanup failures */
    });
    return json({ error: profileError.message }, 400);
  }

  log(fn, 201, 'SUCCESS', req, { userId: authUser.user.id, username: normalizedUsername, role });
  return json({ id: authUser.user.id }, 201);
});

// Build a human-readable message from Supabase's weak_password reasons list.
function buildWeakPasswordMessage(reasons: unknown[]): string {
  const parts: string[] = [];
  for (const reason of reasons) {
    const r = String(reason || '').toLowerCase();
    if (r.includes('length') || r.includes('too short') || r.includes('min')) {
      parts.push('at least 8 characters');
    } else if (r.includes('upper') || r.includes('uppercase')) {
      parts.push('an uppercase letter');
    } else if (r.includes('lower') || r.includes('lowercase')) {
      parts.push('a lowercase letter');
    } else if (r.includes('digit') || r.includes('number')) {
      parts.push('a number');
    } else if (r.includes('symbol') || r.includes('special') || /[^a-z0-9 ]/.test(r)) {
      parts.push('a symbol');
    } else if (r) {
      parts.push(r);
    }
  }
  if (parts.length === 0) {
    return 'Password does not meet the password policy.';
  }
  return `Password must be ${parts.slice(0, -1).join(', ')}, and ${parts[parts.length - 1]}.`;
}
