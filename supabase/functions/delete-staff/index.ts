import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  json,
  log,
  optionsResponse,
  verifyOwner,
} from '../_shared/mod.ts';

Deno.serve(async (req) => {
  const fn = 'delete-staff';

  // Handle CORS preflight.
  if (req.method === 'OPTIONS') {
    return optionsResponse(req);
  }
  if (req.method !== 'POST') {
    log(fn, 405, 'METHOD_NOT_ALLOWED');
    return json({ error: 'Method not allowed.' }, 405);
  }

  let body: { userId?: string };
  try {
    body = await req.json();
  } catch {
    log(fn, 400, 'INVALID_REQUEST_BODY');
    return json({ error: 'Invalid request body.' }, 400);
  }

  const { userId } = body;

  if (!userId || typeof userId !== 'string') {
    log(fn, 400, 'MISSING_REQUIRED_FIELDS');
    return json({ error: 'User id is required.' }, 400);
  }

  // Service-role client: the function is the sole gatekeeper.
  const serviceClient = createClient(
    // @ts-ignore - Deno env available at Edge Function runtime
    Deno.env.get('SUPABASE_URL') || '',
    // @ts-ignore
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''
  );

  // Verify the caller is an active owner.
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

  // Block self-delete.
  if (userId === callerUserId) {
    log(fn, 403, 'FORBIDDEN_SELF_DELETE', req, { userId });
    return json({ error: 'You cannot delete your own account.' }, 403);
  }

  // Confirm the target staff account exists.
  const { data: profile, error: profileError } = await serviceClient
    .from('profiles')
    .select('id, username, full_name, role, is_active')
    .eq('id', userId)
    .maybeSingle();

  if (profileError) {
    log(fn, 500, 'PROFILE_LOOKUP_FAILED', req, { userId });
    return json({ error: 'User lookup failed.' }, 500);
  }
  if (!profile) {
    log(fn, 404, 'USER_NOT_FOUND', req, { userId });
    return json({ error: 'User not found.' }, 404);
  }

  // Block deleting the last owner/admin.
  if (profile.role === 'owner') {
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
      log(fn, 403, 'FORBIDDEN_LAST_OWNER', req, { userId });
      return json({ error: 'Cannot delete the last owner account.' }, 403);
    }
  }

  // Check for clinical/billing records linked to this staff member. If any exist,
  // refuse to delete (no cascade of clinical data) and suggest deactivation instead.
  const linkedChecks: Array<Promise<{ exists: boolean }>> = [
    // Visits created by or assigned to this staff member.
    (async () => {
      const { data, error } = await serviceClient
        .from('visits')
        .select('id')
        .or(`created_by.eq.${userId},assigned_doctor_id.eq.${userId}`)
        .limit(1);
      return { exists: !error && data && data.length > 0 };
    })(),
    // Vitals recorded by this staff member.
    (async () => {
      const { data, error } = await serviceClient
        .from('vitals')
        .select('id')
        .eq('recorded_by', userId)
        .limit(1);
      return { exists: !error && data && data.length > 0 };
    })(),
    // Consultations where this staff member is the doctor.
    (async () => {
      const { data, error } = await serviceClient
        .from('consultations')
        .select('id')
        .eq('doctor_id', userId)
        .limit(1);
      return { exists: !error && data && data.length > 0 };
    })(),
    // Invoices created by, paid by, or voided by this staff member.
    (async () => {
      const { data, error } = await serviceClient
        .from('invoices')
        .select('id')
        .or(`created_by.eq.${userId},paid_by.eq.${userId},voided_by.eq.${userId}`)
        .limit(1);
      return { exists: !error && data && data.length > 0 };
    })(),
    // Prescription items on visits linked to this staff member.
    (async () => {
      const { data, error } = await serviceClient
        .from('prescription_items')
        .select('id')
        .filter('visit_id', 'in', `(SELECT id FROM visits WHERE created_by = '${userId}' OR assigned_doctor_id = '${userId}')`)
        .limit(1);
      return { exists: !error && data && data.length > 0 };
    })(),
    // Stock movements received or dispensed by this staff member.
    (async () => {
      const { data, error } = await serviceClient
        .from('stock_movements')
        .select('id')
        .or(`received_by.eq.${userId},dispensed_by.eq.${userId}`)
        .limit(1);
      return { exists: !error && data && data.length > 0 };
    })(),
  ];

  const results = await Promise.all(linkedChecks);
  const hasLinked = results.some((r) => r.exists);
  if (hasLinked) {
    log(fn, 409, 'HAS_LINKED_RECORDS', req, { userId, username: profile.username });
    return json(
      { error: 'This staff member has records. Deactivate instead.' },
      409,
    );
  }

  // Delete the staff/profile row first, then the auth user.
  const { error: profileDeleteError } = await serviceClient
    .from('profiles')
    .delete()
    .eq('id', userId);

  if (profileDeleteError) {
    log(fn, 500, 'PROFILE_DELETE_FAILED', req, { userId });
    return json({ error: 'Failed to delete staff profile.' }, 500);
  }

  const { error: authDeleteError } = await serviceClient.auth.admin.deleteUser(
    userId,
  );

  if (authDeleteError) {
    log(fn, 500, 'AUTH_USER_DELETE_FAILED', req, { userId });
    return json({ error: 'Failed to delete auth account.' }, 500);
  }

  log(fn, 200, 'SUCCESS', req, {
    userId,
    username: profile.username,
    role: profile.role,
  });
  return json({ success: true }, 200);
});
