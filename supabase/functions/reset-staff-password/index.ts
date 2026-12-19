// @ts-ignore - Edge Function runs in Deno, esm.sh import resolved at deploy time
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  json,
  log,
  optionsResponse,
  verifyOwner,
  HttpError,
  validatePassword,
} from '../_shared/mod.ts';

Deno.serve(async (req) => {
  const fn = 'reset-staff-password';

  // Handle CORS preflight first, before auth or body parsing.
  if (req.method === 'OPTIONS') {
    return optionsResponse(req);
  }
  if (req.method !== 'POST') {
    log(fn, 405, 'METHOD_NOT_ALLOWED');
    return json({ error: 'Method not allowed.' }, 405);
  }

  let body: { userId?: string; password?: string };
  try {
    body = await req.json();
  } catch {
    log(fn, 400, 'INVALID_REQUEST_BODY');
    return json({ error: 'Invalid request body.' }, 400);
  }

  const { userId, password } = body;

  if (!userId || !password) {
    log(fn, 400, 'MISSING_REQUIRED_FIELDS');
    return json({ error: 'User id and password are required.' }, 400);
  }

  const passwordCheck = validatePassword(password);
  if (!passwordCheck.ok) {
    log(fn, 400, passwordCheck.code);
    return json({ error: passwordCheck.message }, 400);
  }

  const serviceClient = createClient(
    // @ts-ignore - Deno env available at Edge Function runtime
    Deno.env.get('SUPABASE_URL') || '',
    // @ts-ignore
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''
  );

  // Verify the caller is an active owner (shared helper, sole gatekeeper —
  // identical to create-staff).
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

  // Confirm the target staff account exists before resetting its password.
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

  const { error: updateError } = await serviceClient.auth.admin.updateUserById(userId, { password });
  if (updateError) {
    const msg = String(updateError.message || '');
    if (msg.includes('too short') || msg.includes('weak') || msg.includes('password')) {
      log(fn, 400, 'PASSWORD_POLICY', req, { userId });
      return json({ error: 'Password does not meet the password policy.' }, 400);
    }
    log(fn, 400, 'RESET_FAILED', req, { userId });
    return json({ error: 'Failed to reset password.' }, 400);
  }

  log(fn, 200, 'SUCCESS', req, { userId });
  return json({ success: true }, 200);
});
