import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';

dotenv.config({ path: new URL('../.env', import.meta.url).pathname });

const supabase = createClient(
  process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } },
);

async function main() {
  console.log('=== Admitted visits with admission data ===');
  const { data: admitted } = await supabase
    .from('visits')
    .select('id, status, admission_service_id, admission_rate_naira, admission_day_rule')
    .eq('status', 'admitted')
    .not('admission_service_id', 'is', null);

  for (const v of admitted || []) {
    const { data: inv } = await supabase.from('invoices').select('id, invoice_number, status, total_naira').eq('visit_id', v.id);
    console.log(`Visit ${v.id.slice(0,8)}... rate=₦${v.admission_rate_naira} invoice=${inv?.[0]?.invoice_number || 'NONE'}`);
  }

  console.log('\n=== Discharged admission visits with admission data ===');
  const { data: discharged } = await supabase
    .from('visits')
    .select('id, status, admission_service_id, admission_rate_naira, billable_days, admission_charge_naira')
    .not('admitted_at', 'is', null)
    .not('discharged_at', 'is', null)
    .not('admission_service_id', 'is', null);
  for (const v of discharged || []) {
    const { data: inv } = await supabase.from('invoices').select('id, invoice_number, status, total_naira').eq('visit_id', v.id);
    console.log(`Visit ${v.id.slice(0,8)}... rate=₦${v.admission_rate_naira} days=${v.billable_days} charge=₦${v.admission_charge_naira} invoice=${inv?.[0]?.invoice_number || 'NONE'}`);
  }
}

main().catch(err => { console.error('FATAL:', err); process.exit(1); });
