import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';

dotenv.config({ path: new URL('../.env', import.meta.url).pathname });

const supabase = createClient(
  process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } },
);

async function main() {
  // Try listing auth users via the service role
  const { data: users, error } = await supabase.auth.admin.listUsers();
  if (error) {
    console.error('auth.admin.listUsers ERROR:', error.message);
    process.exit(1);
  }
  console.log('Auth users:');
  console.table((users?.users || []).map(u => ({
    id: u.id,
    email: u.email,
    email_confirmed: u.email_confirmed_at ? 'yes' : 'no',
    created_at: u.created_at,
  })));
}

main().catch(err => { console.error('FATAL:', err); process.exit(1); });
