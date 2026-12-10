import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';

dotenv.config({ path: new URL('../.env', import.meta.url).pathname });

const supabase = createClient(
  process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } },
);

async function main() {
  // Check if visits is a table or view
  const { data: kind } = await supabase
    .from('information_schema.tables')
    .select('table_type')
    .eq('table_name', 'visits')
    .single();
  console.log('visits table_type:', kind);

  // Count all visits
  const { count: totalCount, error: e1 } = await supabase
    .from('visits')
    .select('*', { count: 'exact', head: true });
  console.log(`Total visits count: ${totalCount}`, e1 ? e1.message : '');

  // Count visits created today
  const today = new Date().toISOString().split('T')[0];
  const { count: todayCount, error: e2 } = await supabase
    .from('visits')
    .select('*', { count: 'exact', head: true })
    .gte('created_at', `${today}T00:00:00Z`)
    .lt('created_at', `${new Date(Date.now() + 86400000).toISOString().split('T')[0]}T00:00:00Z`);
  console.log(`Visits created today: ${todayCount}`, e2 ? e2.message : '');

  // Check most recent visits
  const { data: recent, error: e3 } = await supabase
    .from('visits')
    .select('id, patient_id, reason, status, created_at')
    .order('created_at', { ascending: false })
    .limit(5);
  if (e3) console.error('recent visits error:', e3.message);
  else {
    console.log('\nMost recent 5 visits:');
    recent?.forEach(v => console.log(`  ${v.id.slice(0,8)} status=${v.status} created_at=${v.created_at} patient=${v.patient_id?.slice(0,8)}`));
  }

  // RLS policies on visits
  const { data: policies } = await supabase
    .from('pg_policies')
    .select('policyname, cmd, qual, with_check')
    .eq('tablename', 'visits');
  console.log('\nRLS policies on visits:');
  console.table(policies || []);

  // RLS enabled?
  const { data: rls } = await supabase
    .from('pg_class')
    .select('relname, relrowsecurity, relforcerowsecurity')
    .eq('relname', 'visits');
  console.log('\nRLS status:', rls);
}

main().catch(err => { console.error('FATAL:', err); process.exit(1); });
