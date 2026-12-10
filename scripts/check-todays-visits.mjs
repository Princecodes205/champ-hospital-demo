import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';

dotenv.config({ path: new URL('../.env', import.meta.url).pathname });

const supabase = createClient(
  process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } },
);

async function main() {
  const now = new Date();
  const today = now.toISOString().split('T')[0];
  console.log('Today (UTC):', today);

  // All visits count
  const { data: allVisits, error: e1 } = await supabase
    .from('visits')
    .select('id, status, created_at, patient_id')
    .order('created_at', { ascending: true });
  if (e1) { console.error('visits query error:', e1.message); process.exit(1); }
  console.log(`\nTotal visits: ${allVisits.length}`);

  // Visits created today (UTC date)
  const todayVisits = allVisits.filter(v => v.created_at.startsWith(today));
  console.log(`Visits created today (UTC): ${todayVisits.length}`);
  todayVisits.forEach(v => console.log(`  ${v.id.slice(0,8)} status=${v.status} created_at=${v.created_at}`));

  // Visits by date (last 7 days)
  console.log('\nVisits by date (last 7 days):');
  const byDate = {};
  for (const v of allVisits) {
    const d = v.created_at.split('T')[0];
    byDate[d] = (byDate[d] || 0) + 1;
  }
  Object.entries(byDate).sort().slice(-7).forEach(([d, c]) => console.log(`  ${d}: ${c} visits`));

  // Patients count
  const { data: patients, error: e2 } = await supabase.from('patients').select('id, patient_number, full_name');
  if (e2) { console.error('patients query error:', e2.message); } else {
    console.log(`\nTotal patients: ${patients.length}`);
  }

  // Check if queue fetch works (with patients join)
  const { data: queue, error: e3 } = await supabase
    .from('visits')
    .select('*, patients(*)')
    .order('created_at', { ascending: true })
    .limit(5);
  if (e3) { console.error('queue fetch error:', e3.message); } else {
    console.log(`\nQueue fetch works: ${queue.length} rows, first has patients: ${!!queue[0]?.patients}`);
  }
}

main().catch(err => { console.error('FATAL:', err); process.exit(1); });
