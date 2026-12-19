// @ts-ignore - Edge Function runs in Deno, esm.sh import resolved at deploy time
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  json,
  log,
  optionsResponse,
  verifyOwner,
  HttpError,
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

  const serviceClient = createClient(
    // @ts-ignore - Deno env available at Edge Function runtime
    Deno.env.get('SUPABASE_URL') || '',
    // @ts-ignore
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''
  );

  // Verify the caller is an active owner (shared helper, sole gatekeeper —
  // identical to create-staff).
  let callerUserId: string;
  try {
    callerUserId = await verifyOwner(req, serviceClient);
  } catch (err) {
    if (err instanceof HttpError) {
      log(fn, err.status, err.code);
      return json({ error: err.message }, err.status);
    }
    log(fn, 500, 'OWNER_CHECK_FAILED');
    return json({ error: 'Owner check failed.' }, 500);
  }

  // Owner cannot deactivate or reactivate their own account.
  if (userId === callerUserId) {
    log(fn, 403, 'SELF_TOGGLE', req, { userId });
    return json({ error: 'You cannot deactivate or reactivate your own account.' }, 403);
  }

  const { data: targetProfile, error: targetError } = await serviceClient
    .from('profiles')
    .select('id, username, role, is_active')
    .eq('id', userId)
    .maybeSingle();

  if (targetError) {
    log(fn, 500, 'USER_LOOKUP_FAILED', req, { userId });
    return json({ error: 'User lookup failed.' }, 500);
  }
  if (!targetProfile) {
    log(fn, 404, 'USER_NOT_FOUND', req, { userId });
    return json({ error: 'User not found.' }, 404);
  }

  if (targetProfile.is_active === is_active) {
    log(fn, 200, 'ALREADY', req, { userId, is_active });
    return json({ success: true, already: is_active }, 200);
  }

  // Cannot deactivate the last active owner.
  if (is_active === false && targetProfile.role === 'owner') {
    const { data: owners, error: ownersError } = await serviceClient
      .from('profiles')
      .select('id')
      .eq('role', 'owner')
      .eq('is_active', true);

    if (ownersError) {
      log(fn, 500, 'OWNER_COUNT_FAILED', req, { userId });
      return json({ error: 'Unable to verify owner count.' }, 500);
    }
    if (!owners || owners.length <= 1) {
      log(fn, 403, 'LAST_OWNER', req, { userId });
      return json({ error: 'Cannot deactivate the last owner account.' }, 403);
    }
  }

  const { error: updateError } = await serviceClient
    .from('profiles')
    .update({ is_active })
    .eq('id', userId);

  if (updateError) {
    log(fn, 400, 'UPDATE_FAILED', req, { userId });
    return json({ error: 'Failed to update account status.' }, 400);
  }

  try {
    await serviceClient.auth.admin.updateUserById(userId, { banned: !is_active });
  } catch {
    return json({ error: 'Failed to update account status.' }, 500);
  }

  log(fn, 200, 'SUCCESS', req, { userId, is_active });
  return json({ success: true }, 200);
});
