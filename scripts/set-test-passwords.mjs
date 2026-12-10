import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';

dotenv.config({ path: new URL('../.env', import.meta.url).pathname });

const supabase = createClient(
  process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } },
);

const PASSWORD = 'password123';

async function main() {
  const { data: users } = await supabase.auth.admin.listUsers();
  const targets = [
    { email: 'champ@staff.champhospital.internal', role: 'owner' },
    { email: 'sam@staff.champhospital.internal', role: 'doctor' },
    { email: 'nurse_jane@staff.champhospital.internal', role: 'nurse' },
    { email: 'sammy@staff.champhospital.internal', role: 'pharmacist' },
  ];

  for (const { email, role } of targets) {
    const user = (users?.users || []).find(u => u.email === email);
    if (!user) {
      console.error(`Auth user not found: ${email} (${role})`);
      continue;
    }
    const { error } = await supabase.auth.admin.updateUserById(user.id, { password: PASSWORD });
    if (error) {
      console.error(`Failed to set password for ${email} (${role}):`, error.message);
    } else {
      console.log(`Set password for ${email} (${role}): ${PASSWORD}`);
    }
  }

  console.log('\nUse these credentials for verify-stage2c-api.mjs:');
  console.table(targets.map(t => ({ role: t.role, email: t.email, password: PASSWORD })));
}

main().catch(err => { console.error('FATAL:', err); process.exit(1); });
