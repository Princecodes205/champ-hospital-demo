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
      log(fn, 400, 'CREATE_AUTH_USER_FAILED', req, { code: createError?.code, status: createError?.status });
      const msg = String(createError?.message || '');
      if (msg.includes('already exists') || msg.includes('duplicate')) {
        log(fn, 409, 'USERNAME_TAKEN', req, { username: normalizedUsername });
        return json({ error: `Username '${username}' is already taken.` }, 409);
      }
      return json({ error: createError.message }, 400);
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
