import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';

dotenv.config({ path: new URL('../.env', import.meta.url).pathname });

const supabase = createClient(
  process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } },
);

async function main() {
  // 2. Insert the 3 admission services directly (idempotent by name)
  const admissionServices = [
    { name: 'General ward', unit_price_naira: 4000, is_visit_fee: false, is_active: true, is_admission_fee: true },
    { name: 'Private room', unit_price_naira: 12000, is_visit_fee: false, is_active: true, is_admission_fee: true },
    { name: 'Observation bed', unit_price_naira: 7000, is_visit_fee: false, is_active: true, is_admission_fee: true },
  ];

  for (const svc of admissionServices) {
    // Try insert first
    const { data: ins, error: eIns } = await supabase.from('services').insert(svc).select();
    if (eIns) {
      console.log(`Insert failed for ${svc.name}: ${eIns.message} — trying update by name`);
      // Try update by name (in case it exists but with wrong flag)
      const { data: upd, error: eUpd } = await supabase
        .from('services')
        .update({ unit_price_naira: svc.unit_price_naira, is_active: svc.is_active, is_admission_fee: svc.is_admission_fee })
        .eq('name', svc.name)
        .select();
      if (eUpd) {
        console.error(`  Update also failed for ${svc.name}: ${eUpd.message}`);
      } else {
        console.log(`  Updated existing service ${svc.name}:`, upd?.length, 'rows');
      }
    } else {
      console.log(`Inserted service ${svc.name}:`, ins?.[0]?.id);
    }
  }

  // 3. Verify
  const { data: allServices, error: eAll } = await supabase
    .from('services')
    .select('id, name, unit_price_naira, is_admission_fee, is_active')
    .order('unit_price_naira', { ascending: true });
  console.log('\nAll services:');
  console.table(allServices);
  const admission = allServices?.filter(s => s.is_admission_fee);
  console.log(`\nAdmission services count: ${admission?.length ?? 0}`);
}

main().catch(err => { console.error('FATAL:', err); process.exit(1); });
