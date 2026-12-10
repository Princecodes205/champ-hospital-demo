import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';

dotenv.config({ path: new URL('../.env', import.meta.url).pathname });

const supabase = createClient(
  process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } },
);

async function main() {
  console.log('=== Visits WITH admission billing data (seed-inserted) ===');
  const { data: withAdmission } = await supabase
    .from('visits')
    .select('id, status, ward, admitted_at, discharged_at, admission_service_id, admission_rate_naira, admission_day_rule, billable_days, admission_charge_naira')
    .not('admission_service_id', 'is', null);
  console.log(`Count: ${withAdmission?.length ?? 0}`);
  console.table(withAdmission || []);

  console.log('\n=== Admission invoice lines ===');
  const { data: lines } = await supabase
    .from('invoice_items')
    .select('invoice_id, description, quantity, unit_price_naira, line_total_naira, source')
    .eq('source', 'admission');
  console.log(`Count: ${lines?.length ?? 0}`);
  console.table(lines || []);

  console.log('\n=== admission_rate_changes ===');
  const { data: arc } = await supabase.from('admission_rate_changes').select('*');
  console.log(`Count: ${arc?.length ?? 0}`);
  console.table(arc || []);
}

main().catch(err => { console.error('FATAL:', err); process.exit(1); });
