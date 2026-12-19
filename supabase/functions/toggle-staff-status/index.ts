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
  const fn = 'toggle-staff-status';

  if (req.method === 'OPTIONS') {
    return optionsResponse();
  }
  if (req.method !== 'POST') {
    return json({ error: 'Method not allowed.' }, 405);
  }

  let body: { userId?: string; is_active?: boolean };
  try {
    body = await req.json();
  } catch {
    return json({ error: 'Invalid request body.' }, 400);
  }

  const { userId, is_active } = body;

  if (userId === undefined || userId === null || is_active === undefined) {
    return json({ error: 'User id and active status are required.' }, 400);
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

  // Owner cannot deactivate or modify their own account.
  if (userId === callerUserId) {
    return json({ error: 'You cannot deactivate or reactivate your own account.' }, 403);
  }

  const { data: targetProfile, error: targetError } = await serviceClient
    .from('profiles')
    .select('id, username, role, is_active')
    .eq('id', userId)
    .maybeSingle();

  if (targetError) {
    return json({ error: 'User lookup failed.' }, 500);
  }
  if (!targetProfile) {
    return json({ error: 'User not found.' }, 404);
  }

  if (targetProfile.is_active === is_active) {
    return json({ success: true, already: is_active }, 200);
  }

  const { error: updateError } = await serviceClient
    .from('profiles')
    .update({ is_active })
    .eq('id', userId);

  if (updateError) {
    return json({ error: 'Failed to update account status.' }, 400);
  }

  try {
    await serviceClient.auth.admin.updateUserById(userId, { banned: !is_active });
  } catch {
    return json({ error: 'Failed to update account status.' }, 500);
  }

  return json({ success: true }, 200);
});
