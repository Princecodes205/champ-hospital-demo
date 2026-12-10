import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';

dotenv.config({ path: new URL('../.env', import.meta.url).pathname });

const supabase = createClient(
  process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } },
);

async function main() {
  const { data: profiles, error } = await supabase.from('profiles').select('id, username, role, is_active');
  if (error) {
    console.error(error.message);
    process.exit(1);
  }
  console.log('Profiles:');
  console.table(profiles || []);
  console.log('\n(Note: profiles are not auth users. Check Supabase Auth > Users for login credentials.)');
}

main().catch(err => { console.error('FATAL:', err); process.exit(1); });
