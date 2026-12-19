import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  json,
  log,
  optionsResponse,
  verifyOwner,
  validatePassword,
} from '../_shared/mod.ts';

Deno.serve(async (req) => {
  const fn = 'reset-staff-password';

  // Handle CORS preflight.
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

  // Owner cannot reset their own password through this endpoint (use the owner
  // password-reset flow instead).
  if (userId === callerUserId) {
    log(fn, 403, 'FORBIDDEN_SELF_RESET');
    return json({ error: 'You cannot reset your own password here.' }, 403);
  }

  // Confirm the target staff account exists before resetting its password.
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

  const { error } = await serviceClient.auth.admin.updateUserById(userId, { password });
  if (error) {
    log(fn, 400, 'RESET_PASSWORD_FAILED', req, { code: error?.code });
    const msg = String(error.message || '');
    if (msg.includes('too short') || msg.includes('weak') || msg.includes('password')) {
      return json({ error: 'Password does not meet the password policy.' }, 400);
    }
    return json({ error: 'Failed to reset password.' }, 400);
  }

  log(fn, 200, 'SUCCESS', req, { userId, username: profile.username, role: profile.role });
  return json({ success: true }, 200);
});
