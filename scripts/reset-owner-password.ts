import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';

// Load configuration from .env only.
dotenv.config({ path: '.env' });

function requiredEnv(name: string, value: string | undefined): string {
  if (!value) {
    console.error(`❌ Missing required environment variable: ${name}`);
    process.exit(1);
  }
  return value;
}

// Fail fast with clear messages naming the missing variable (never its value).
const supabaseUrl = requiredEnv(
  'SUPABASE_URL (or VITE_SUPABASE_URL)',
  process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL,
);
const serviceRoleKey = requiredEnv('SUPABASE_SERVICE_ROLE_KEY', process.env.SUPABASE_SERVICE_ROLE_KEY);
const ownerUsername = requiredEnv('SEED_OWNER_USERNAME', process.env.SEED_OWNER_USERNAME);
const newPassword = requiredEnv('RESET_OWNER_PASSWORD', process.env.RESET_OWNER_PASSWORD);
const anonKey = requiredEnv('VITE_SUPABASE_ANON_KEY', process.env.VITE_SUPABASE_ANON_KEY);

// The new password must be at least 12 characters.
if (newPassword.length < 12) {
  console.error('❌ RESET_OWNER_PASSWORD must be at least 12 characters long.');
  process.exit(1);
}

// Username -> internal auth email mapping (same as seed-local.cjs / create-staff).
const OWNER_EMAIL = `${ownerUsername.toLowerCase()}@staff.champhospital.internal`;

const admin = createClient(supabaseUrl, serviceRoleKey);
const anon = createClient(supabaseUrl, anonKey);

async function main() {
  // 2. Look up the profile by username.
  const { data: profile, error: profileError } = await admin
    .from('profiles')
    .select('id, username, role, is_active')
    .eq('username', ownerUsername.toLowerCase())
    .single();

  if (profileError || !profile) {
    console.error(`❌ No profile found for username "${ownerUsername}".`);
    process.exit(1);
  }

  // Refuse unless this is the owner account.
  if (profile.role !== 'owner') {
    console.error(
      `❌ Profile for "${ownerUsername}" has role "${profile.role}", expected "owner". This script resets the owner account only.`,
    );
    process.exit(1);
  }

  // 3. Report state without printing secrets.
  console.log(`Profile: ${profile.username}`);
  console.log(`Role: ${profile.role}`);
  console.log(`is_active: ${profile.is_active}`);

  if (!profile.is_active) {
    const { error: activateError } = await admin
      .from('profiles')
      .update({ is_active: true })
      .eq('id', profile.id);
    if (activateError) {
      console.error(`❌ Failed to activate profile: ${activateError.message}`);
      process.exit(1);
    }
    console.log('is_active was false; set to true.');
  }

  // Report whether the auth user exists.
  const { data: authUser, error: getUserError } = await admin.auth.admin.getUserById(
    profile.id,
  );
  if (getUserError || !authUser?.user) {
    console.log('Auth user: not found');
  } else {
    console.log('Auth user: found');
  }

  // 4. Set the new password via the auth admin API (service role key).
  const { error: updateError } = await admin.auth.admin.updateUserById(profile.id, {
    password: newPassword,
  });
  if (updateError) {
    console.error(`❌ Failed to set password: ${updateError.message}`);
    process.exit(1);
  }
  console.log('Password updated.');

  // 5. Verify by signing in with the anon key.
  const { data: signInData, error: signInError } = await anon.auth.signInWithPassword({
    email: OWNER_EMAIL,
    password: newPassword,
  });

  if (signInError || !signInData?.user) {
    console.log('Login check failed');
    if (signInError) {
      console.log(signInError.message);
    }
    try {
      await anon.auth.signOut();
    } catch {
      // Ignore sign-out errors during a failed verification.
    }
    process.exit(1);
  }

  console.log('Login check passed');
  await anon.auth.signOut();

  // 6. Final reminder.
  console.log('Done. Remove RESET_OWNER_PASSWORD from .env now.');
}

main().catch((err) => {
  console.error(`❌ Unexpected error: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
