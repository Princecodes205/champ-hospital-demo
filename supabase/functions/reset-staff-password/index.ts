import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

// CORS headers shared across all responses (success and error).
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
  const fn = 'reset-staff-password';

  // Handle CORS preflight first, before auth or body parsing.
  if (req.method === 'OPTIONS') {
    return optionsResponse();
  }
  if (req.method !== 'POST') {
    return json({ error: 'Method not allowed.' }, 405);
  }

  let body: { userId?: string; password?: string };
  try {
    body = await req.json();
  } catch {
    return json({ error: 'Invalid request body.' }, 400);
  }

  const { userId, password } = body;

  if (!userId || !password) {
    return json({ error: 'User id and password are required.' }, 400);
  }

  if (typeof password !== 'string' || password.length < 8) {
    return json({ error: 'Password must be at least 8 characters.' }, 400);
  }

  const serviceClient = createClient(
    Deno.env.get('SUPABASE_URL') || '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''
  );

  // Verify the caller is an active owner.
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

  // Owner cannot reset their own password through this endpoint.
  if (userId === callerUserId) {
    return json({ error: 'You cannot reset your own password here.' }, 403);
  }

  // Confirm the target staff account exists before resetting its password.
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

  const { error: updateError } = await serviceClient.auth.admin.updateUserById(userId, { password });
  if (updateError) {
    const msg = String(updateError.message || '');
    if (msg.includes('too short') || msg.includes('weak') || msg.includes('password')) {
      return json({ error: 'Password does not meet the password policy.' }, 400);
    }
    return json({ error: 'Failed to reset password.' }, 400);
  }

  return json({ success: true }, 200);
});
