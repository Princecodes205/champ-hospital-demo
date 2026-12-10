import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';

dotenv.config({ path: new URL('../.env', import.meta.url).pathname });

const SUPABASE_URL = process.env.VITE_SUPABASE_URL;
const ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY;

const anon = createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false } });

async function signIn(email, pass) {
  const { data, error } = await anon.auth.signInWithPassword({ email, password: pass });
  if (error) throw new Error(`sign in ${email}: ${error.message}`);
  return createClient(SUPABASE_URL, ANON_KEY, {
    headers: { Authorization: `Bearer ${data.session.access_token}` },
    auth: { persistSession: false },
  });
}

async function main() {
  // Sign in as owner
  const owner = await signIn('champ@staff.champhospital.internal', 'password123');
  const { data: me, error: meErr } = await owner.auth.getUser();
  console.log('Signed in as:', me?.user?.email, meErr ? meErr.message : '');

  // Try fetching visits (same as frontend useVisitQueue)
  const { data: visits, error: vErr } = await owner
    .from('visits')
    .select('*, patients(*)')
    .order('created_at', { ascending: true })
    .limit(5);
  console.log(`Visits visible to owner: ${visits?.length ?? 0}`, vErr ? `ERROR: ${vErr.message}` : '');

  if (visits && visits.length > 0) {
    visits.forEach(v => console.log(`  ${v.id.slice(0,8)} status=${v.status} patient=${v.patients?.full_name}`));
  }

  // Sign in as nurse
  const nurse = await signIn('nurse_jane@staff.champhospital.internal', 'password123');
  const { data: nVisits, error: nErr } = await nurse
    .from('visits')
    .select('*, patients(*)')
    .order('created_at', { ascending: true })
    .limit(5);
  console.log(`\nVisits visible to nurse: ${nVisits?.length ?? 0}`, nErr ? `ERROR: ${nErr.message}` : '');

  // Sign in as doctor
  const doctor = await signIn('sam@staff.champhospital.internal', 'password123');
  const { data: dVisits, error: dErr } = await doctor
    .from('visits')
    .select('*, patients(*)')
    .order('created_at', { ascending: true })
    .limit(5);
  console.log(`Visits visible to doctor: ${dVisits?.length ?? 0}`, dErr ? `ERROR: ${dErr.message}` : '');

  // Sign in as pharmacist
  const pharm = await signIn('sammy@staff.champhospital.internal', 'password123');
  const { data: pVisits, error: pErr } = await pharm
    .from('visits')
    .select('*, patients(*)')
    .order('created_at', { ascending: true })
    .limit(5);
  console.log(`Visits visible to pharmacist: ${pVisits?.length ?? 0}`, pErr ? `ERROR: ${pErr.message}` : '');
}

main().catch(err => { console.error('FATAL:', err); process.exit(1); });
