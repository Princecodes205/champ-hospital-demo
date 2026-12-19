import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function optionsResponse(): Response {
  return new Response('ok', { status: 200, headers: corsHeaders });
}

Deno.serve(async (req) => {
  const fn = 'delete-staff';

  if (req.method === 'OPTIONS') {
    return optionsResponse();
  }
  if (req.method !== 'POST') {
    return json({ error: 'Method not allowed.' }, 405);
  }

  let body: { userId?: string };
  try {
    body = await req.json();
  } catch {
    return json({ error: 'Invalid request body.' }, 400);
  }

  const { userId } = body;

  if (!userId || typeof userId !== 'string') {
    return json({ error: 'User id is required.' }, 400);
  }

  const serviceClient = createClient(
    Deno.env.get('SUPABASE_URL') || '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''
  );

  const authHeader = req.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return json({ error: 'Missing authorization header.' }, 401);
  }

  const token = authHeader.slice('Bearer '.length);
  const { data, error } = await serviceClient.auth.getUser(token);
  if (error || !data?.user) {
    return json({ error: 'Not signed in.' }, 401);
  }

  const callerUserId = data.user.id;

  const { data: profile, error: profileError } = await serviceClient
    .from('profiles')
    .select('role, is_active')
    .eq('id', callerUserId)
    .single();

  if (profileError || !profile || profile.role !== 'owner' || !profile.is_active) {
    return json({ error: 'Forbidden: Only active owners can perform this action.' }, 403);
  }

  if (userId === callerUserId) {
    return json({ error: 'You cannot delete your own account.' }, 403);
  }

  const { data: targetProfile, error: targetError } = await serviceClient
    .from('profiles')
    .select('id, username, full_name, role, is_active')
    .eq('id', userId)
    .maybeSingle();

  if (targetError) {
    return json({ error: 'User lookup failed.' }, 500);
  }
  if (!targetProfile) {
    return json({ error: 'User not found.' }, 404);
  }

  // Block deleting the last active owner.
  if (targetProfile.role === 'owner') {
    const { data: owners, error: ownersError } = await serviceClient
      .from('profiles')
      .select('id')
      .eq('role', 'owner')
      .eq('is_active', true);

    if (ownersError) {
      return json({ error: 'Unable to verify owner count.' }, 500);
    }
    if (!owners || owners.length <= 1) {
      return json({ error: 'Cannot delete the last owner account.' }, 403);
    }
  }

  // Check for clinical/billing records linked to this staff member. Refuse to
  // delete (no cascade of clinical data) if any exist.
  const linkedChecks: Array<Promise<{ exists: boolean }>> = [
    (async () => {
      const { data, error } = await serviceClient
        .from('visits')
        .select('id')
        .or(`created_by.eq.${userId},assigned_doctor_id.eq.${userId}`)
        .limit(1);
      return { exists: !error && data && data.length > 0 };
    })(),
    (async () => {
      const { data, error } = await serviceClient
        .from('vitals')
        .select('id')
        .eq('recorded_by', userId)
        .limit(1);
      return { exists: !error && data && data.length > 0 };
    })(),
    (async () => {
      const { data, error } = await serviceClient
        .from('consultations')
        .select('id')
        .eq('doctor_id', userId)
        .limit(1);
      return { exists: !error && data && data.length > 0 };
    })(),
    (async () => {
      const { data, error } = await serviceClient
        .from('invoices')
        .select('id')
        .or(`created_by.eq.${userId},paid_by.eq.${userId},voided_by.eq.${userId}`)
        .limit(1);
      return { exists: !error && data && data.length > 0 };
    })(),
    (async () => {
      const { data, error } = await serviceClient
        .from('prescription_items')
        .select('id')
        .filter('visit_id', 'in', `(SELECT id FROM visits WHERE created_by = '${userId}' OR assigned_doctor_id = '${userId}')`)
        .limit(1);
      return { exists: !error && data && data.length > 0 };
    })(),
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
  if (results.some((r) => r.exists)) {
    return json(
      { error: 'This staff member has records. Deactivate instead.' },
      409,
    );
  }

  const { error: profileDeleteError } = await serviceClient
    .from('profiles')
    .delete()
    .eq('id', userId);

  if (profileDeleteError) {
    return json({ error: 'Failed to delete staff profile.' }, 500);
  }

  const { error: authDeleteError } = await serviceClient.auth.admin.deleteUser(
    userId,
  );

  if (authDeleteError) {
    return json({ error: 'Failed to delete auth account.' }, 500);
  }

  return json({ success: true }, 200);
});
