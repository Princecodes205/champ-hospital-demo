// @ts-ignore - Edge Function runs in Deno, esm.sh import resolved at deploy time
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

// CORS headers shared across all responses.
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

// Valid staff roles — kept in sync with Profile.role and the DB user_role enum.
const VALID_ROLES = ['owner', 'doctor', 'nurse', 'pharmacist'] as const;

function json(body: unknown, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function log(...args: unknown[]) {
  console.log('[create-staff]', ...args);
}

// @ts-ignore - Deno global available at Edge Function runtime
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    log('METHOD_NOT_ALLOWED', req.method);
    return json({ error: 'Method not allowed' }, 405);
  }

  log('REQUEST_START', req.method, req.url);

  const authHeader = req.headers.get('Authorization');
  if (!authHeader) {
    log('FAIL: missing auth header');
    return json({ error: 'Missing Auth header' }, 401);
  }

  // @ts-ignore
  const supabaseClient = createClient(
    // @ts-ignore
    Deno.env.get('SUPABASE_URL') || '',
    // @ts-ignore
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''
  );

  // @ts-ignore
  const hasUrl = !!Deno.env.get('SUPABASE_URL');
  // @ts-ignore
  const hasServiceKey = !!Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  log('ENV_CHECK', { hasUrl, hasServiceKey });
  if (!hasUrl || !hasServiceKey) {
    log('FAIL: missing supabase env config');
    return json({ error: 'Server configuration error.' }, 500);
  }

  // Verify the caller is an active owner.
  let user: { id: string } | null = null;
  try {
    const { data: { user: u }, error: authError } = await supabaseClient.auth.getUser(
      authHeader.replace('Bearer ', ''),
    );
    user = u;
    if (authError || !user) {
      log('FAIL: unauthorized', authError?.message);
      return json({ error: 'Unauthorized' }, 401);
    }
    log('AUTH_OK', { userId: user.id });
  } catch (err) {
    log('FAIL: auth.getUser threw', err);
    return json({ error: 'Auth service error.' }, 500);
  }

  let profile: { role?: string; is_active?: boolean } | null = null;
  try {
    const { data: p, error: profileError } = await supabaseClient
      .from('profiles')
      .select('role, is_active')
      .eq('id', user.id)
      .single();
    profile = p;
    if (profileError) {
      log('FAIL: profiles.select threw', profileError?.message);
      return json({ error: 'Profile lookup failed.' }, 500);
    }
  } catch (err) {
    log('FAIL: profiles.select threw', err);
    return json({ error: 'Profile lookup failed.' }, 500);
  }

  if (!profile || profile.role !== 'owner' || !profile.is_active) {
    log('FAIL: not an active owner', { profile });
    return json({ error: 'Forbidden: Only active owners can create staff' }, 403);
  }
  log('OWNER_OK', { userId: user.id });

  let body: { username?: string; password?: string; full_name?: string; role?: string };
  try {
    body = await req.json();
    log('BODY_PARSED', { username: body.username, role: body.role, hasPassword: !!body.password });
  } catch {
    log('FAIL: invalid request body');
    return json({ error: 'Invalid request body' }, 400);
  }

  const { username, password, full_name, role } = body;

  if (!username || !password || !full_name) {
    log('FAIL: missing required fields');
    return json({ error: 'Username, password and full name are required.' }, 400);
  }
  if (!role || !VALID_ROLES.includes(role as any)) {
    log('FAIL: invalid role', { role });
    return json(
      { error: `Invalid role. Must be one of: ${VALID_ROLES.join(', ')}.` },
      400,
    );
  }

  const normalizedUsername = username.toLowerCase();

  // Supabase Auth requires an email, but staff use username + password only.
  // Generate an internal synthetic identifier (not exposed to users).
  const internalAuthId = `${normalizedUsername}@staff.champhospital.internal`;

  // Step 1: Check if username already exists in profiles (authoritative check).
  const { data: existingProfile, error: profileLookupError } = await supabaseClient
    .from('profiles')
    .select('id, username')
    .eq('username', normalizedUsername)
    .maybeSingle();

  if (profileLookupError) {
    log('FAIL: profiles.username lookup', profileLookupError.message);
    return json({ error: 'Username availability check failed.' }, 500);
  }
  if (existingProfile) {
    log('FAIL: duplicate username', { username: normalizedUsername });
    return json({ error: `Username '${username}' is already taken.` }, 400);
  }

  // Step 2: Find any existing auth user with this synthetic email.
  let authUser: { user: { id: string } } | null = null;
  try {
    const { data: allUsers, error: listError } = await supabaseClient.auth.admin.listUsers();
    if (listError) {
      log('FAIL: auth.admin.listUsers', listError.message);
      return json({ error: 'Username availability check failed.' }, 500);
    }

    const existingAuthUser = allUsers?.users?.find(
      (u: any) => u.email === internalAuthId,
    );

    if (existingAuthUser) {
      log('FOUND_EXISTING_AUTH_USER', { userId: existingAuthUser.id, email: existingAuthUser.email });

      const { data: profileForAuthUser } = await supabaseClient
        .from('profiles')
        .select('id, username')
        .eq('id', existingAuthUser.id)
        .maybeSingle();

      if (profileForAuthUser) {
        log('FAIL: auth user already has profile', { userId: existingAuthUser.id });
        return json({ error: `Username '${username}' is already taken.` }, 400);
      }

      log('ADOPTING_ORPHANED_AUTH_USER', { userId: existingAuthUser.id, username: normalizedUsername });

      const { error: updateError } = await supabaseClient.auth.admin.updateUserById(
        existingAuthUser.id,
        { password, email_confirm: true, user_metadata: { username: normalizedUsername } },
      );
      if (updateError) {
        log('FAIL: updateUserById (adopt orphan)', updateError.message);
        return json({ error: updateError.message }, 400);
      }

      authUser = { user: { id: existingAuthUser.id } };
      log('AUTH_USER_ADOPTED', { userId: existingAuthUser.id });
    } else {
      const { data, error: createError } = await supabaseClient.auth.admin.createUser({
        email: internalAuthId,
        password,
        email_confirm: true,
        user_metadata: { username: normalizedUsername },
      });
      if (createError) {
        log('FAIL: auth.admin.createUser full error:', createError);
        log('FAIL: auth.admin.createUser message:', createError?.message);
        log('FAIL: auth.admin.createUser status:', createError?.status);
        log('FAIL: auth.admin.createUser code:', createError?.code);

        const msg = String(createError?.message || '');
        if (msg.includes('already exists') || msg.includes('duplicate')) {
          log('FALLBACK: retrying listUsers after createUser failure');
          const { data: retryUsers, error: retryError } = await supabaseClient.auth.admin.listUsers();
          if (!retryError) {
            const retryAuthUser = retryUsers?.users?.find(
              (u: any) => u.email === internalAuthId,
            );
            if (retryAuthUser) {
              log('FALLBACK: found existing auth user on retry', { userId: retryAuthUser.id });
              const { error: updateError } = await supabaseClient.auth.admin.updateUserById(
                retryAuthUser.id,
                { password, email_confirm: true, user_metadata: { username: normalizedUsername } },
              );
              if (updateError) {
                log('FALLBACK: updateUserById failed', updateError.message);
                return json({ error: updateError.message }, 400);
              }
              authUser = { user: { id: retryAuthUser.id } };
              log('FALLBACK: auth user adopted', { userId: retryAuthUser.id });
            }
          }
        }

        if (!authUser) {
          return json({ error: createError.message }, 400);
        }
      } else {
        if (!data?.user) {
          log('FAIL: auth.admin.createUser returned no user', { data });
          return json({ error: 'Auth user creation returned no user.' }, 500);
        }
        authUser = data;
        log('AUTH_USER_CREATED', { userId: data.user.id });
      }
    }
  } catch (err) {
    log('FAIL: auth lookup/create threw', err);
    return json({ error: 'Auth service error.' }, 500);
  }

  if (!authUser) {
    log('FAIL: authUser missing after create/adopt');
    return json({ error: 'Auth user creation failed.' }, 500);
  }

  const { error: profileError } = await supabaseClient
    .from('profiles')
    .upsert(
      {
        id: authUser!.user.id,
        username: normalizedUsername,
        full_name,
        role,
      },
      { onConflict: 'id' },
    );

  if (profileError) {
    log('FAIL: profiles.upsert', profileError.message);
    await supabaseClient.auth.admin.deleteUser(authUser!.user.id).catch(() => {
      /* ignore cleanup failures */
    });
    return json({ error: profileError.message }, 400);
  }

  log('SUCCESS', { userId: authUser!.user.id, username: normalizedUsername, role });
  return json({ id: authUser!.user.id }, 201);
});
