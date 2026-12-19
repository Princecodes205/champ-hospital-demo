import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  json,
  log,
  optionsResponse,
  verifyOwner,
} from '../_shared/mod.ts';

Deno.serve(async (req) => {
  const fn = 'toggle-staff-status';

  // Handle CORS preflight.
  if (req.method === 'OPTIONS') {
    return optionsResponse(req);
  }
  if (req.method !== 'POST') {
    log(fn, 405, 'METHOD_NOT_ALLOWED');
    return json({ error: 'Method not allowed.' }, 405);
  }

  let body: { userId?: string; is_active?: boolean };
  try {
    body = await req.json();
  } catch {
    log(fn, 400, 'INVALID_REQUEST_BODY');
    return json({ error: 'Invalid request body.' }, 400);
  }

  const { userId, is_active } = body;

  if (userId === undefined || userId === null || is_active === undefined) {
    log(fn, 400, 'MISSING_REQUIRED_FIELDS');
    return json({ error: 'User id and active status are required.' }, 400);
  }

  // Verify the caller is an active owner (shared helper, sole gatekeeper).
  const serviceClient = createClient(
    Deno.env.get('SUPABASE_URL') || '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''
  );
  let callerUserId: string;
  try {
    callerUserId = await verifyOwner(req, serviceClient);
  } catch (err) {
    if (err && typeof err.status === 'number' && err.code) {
      log(fn, err.status, err.code);
      return json({ error: err.message }, err.status);
    }
    log(fn, 500, 'OWNER_CHECK_FAILED');
    return json({ error: 'Owner check failed.' }, 500);
  }

  // Owner cannot deactivate or modify their own account.
  if (userId === callerUserId) {
    log(fn, 403, 'FORBIDDEN_SELF_ACTION');
    return json({ error: 'You cannot deactivate or reactivate your own account.' }, 403);
  }

  // Confirm the target staff account exists.
  const { data: profile, error: profileError } = await serviceClient
    .from('profiles')
    .select('id, username, role, is_active')
    .eq('id', userId)
    .maybeSingle();

  if (profileError) {
    log(fn, 500, 'PROFILE_LOOKUP_FAILED');
    return json({ error: 'User lookup failed.' }, 500);
  }
  if (!profile) {
    log(fn, 404, 'USER_NOT_FOUND');
    return json({ error: 'User not found.' }, 404);
  }

  // Already in the requested state → idempotent success (no-op).
  if (profile.is_active === is_active) {
    log(fn, 200, 'ALREADY_IN_STATE', req, { userId, is_active });
    return json({ success: true, already: is_active }, 200);
  }

  // Update the profile flag.
  const { error: updateError } = await serviceClient
    .from('profiles')
    .update({ is_active })
    .eq('id', userId);

  if (updateError) {
    log(fn, 400, 'PROFILE_UPDATE_FAILED');
    return json({ error: 'Failed to update account status.' }, 400);
  }

  // Ban / unban the auth user so no new session can be created while deactivated.
  try {
    await serviceClient.auth.admin.updateUserById(userId, { banned: !is_active });
  } catch (banError) {
    log(fn, 500, 'BAN_UPDATE_FAILED');
    return json({ error: 'Failed to update account status.' }, 500);
  }

  log(fn, 200, 'SUCCESS', req, { userId, username: profile.username, is_active });
  return json({ success: true }, 200);
});
