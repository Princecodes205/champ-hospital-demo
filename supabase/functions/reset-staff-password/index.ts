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

  const serviceClient = createClient(
    // @ts-ignore - Deno env available at Edge Function runtime
    Deno.env.get('SUPABASE_URL') || '',
    // @ts-ignore
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''
  );

  // Verify the caller is an active owner (shared helper, sole gatekeeper).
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
    const code = String(updateError?.code || '');
    const status = Number(updateError?.status || 0);
    const msg = String(updateError?.message || '');

    // Supabase's weak_password error carries a structured "reasons" list
    // (length, characters, etc.). Return it verbatim so the UI can show
    // exactly what is missing. Never log the password itself.
    if (code === 'weak_password') {
      const reasons = Array.isArray(updateError?.reasons) ? updateError.reasons : [];
      log(fn, 400, 'WEAK_PASSWORD', req, { userId, code, status, reasonsCount: reasons.length });
      return json(
        {
          error: buildWeakPasswordMessage(reasons),
          code: 'weak_password',
          reasons,
        },
        400,
      );
    }

    // 404 for a missing user, 400 for "same as old password", 500 otherwise.
    if (status === 404 || msg.toLowerCase().includes('not found') || msg.toLowerCase().includes('user not found')) {
      log(fn, 404, 'USER_NOT_FOUND', req, { userId, code, status });
      return json({ error: 'User not found.' }, 404);
    }
    if (msg.toLowerCase().includes('same as') || msg.toLowerCase().includes('old password') || msg.toLowerCase().includes('already used')) {
      log(fn, 400, 'SAME_AS_OLD_PASSWORD', req, { userId, code, status });
      return json({ error: 'New password must be different from the old password.' }, 400);
    }

    log(fn, 500, 'RESET_FAILED', req, { userId, code, status });
    return json({ error: 'Failed to reset password.' }, 500);
  }

  log(fn, 200, 'SUCCESS', req, { userId });
  return json({ success: true }, 200);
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
