import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';

dotenv.config({ path: new URL('../.env', import.meta.url).pathname });

const supabase = createClient(
  process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } },
);

async function main() {
  console.log('=== Services (all) ===');
  const { data: services, error: e1 } = await supabase
    .from('services')
    .select('id, name, unit_price_naira, is_visit_fee, is_active, is_admission_fee')
    .order('unit_price_naira', { ascending: true });
  if (e1) {
    console.error('services query ERROR:', e1.message);
  } else {
    console.table(services);
    const admission = services?.filter(s => s.is_admission_fee);
    console.log(`\nAdmission services (is_admission_fee = true): ${admission?.length ?? 0}`);
  }

  console.log('\n=== Visits (sample with admission fields) ===');
  const { data: visits, error: e2 } = await supabase
    .from('visits')
    .select('id, status, ward, admitted_at, discharged_at, admission_service_id, admission_rate_naira, admission_day_rule, billable_days, admission_charge_naira')
    .limit(10);
  if (e2) {
    console.error('visits query ERROR:', e2.message);
  } else {
    console.table(visits);
  }

  console.log('\n=== admission_rate_changes table ===');
  const { data: arc, error: e3 } = await supabase.from('admission_rate_changes').select('*').limit(5);
  if (e3) {
    console.error('admission_rate_changes query ERROR:', e3.message);
  } else {
    console.table(arc);
  }

  console.log('\n=== Invoices count ===');
  const { data: inv, error: e4 } = await supabase.from('invoices').select('id, invoice_number, visit_id, status, total_naira');
  if (e4) {
    console.error('invoices query ERROR:', e4.message);
  } else {
    console.log(`Total invoices: ${inv?.length ?? 0}`);
  }
}

main().catch(err => { console.error('FATAL:', err); process.exit(1); });
