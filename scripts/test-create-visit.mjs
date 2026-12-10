import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';

dotenv.config({ path: new URL('../.env', import.meta.url).pathname });

const supabase = createClient(
  process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } },
);

async function main() {
  // Get a patient
  const { data: patients } = await supabase.from('patients').select('id, full_name').limit(3);
  const patient = patients?.[0];
  if (!patient) {
    console.error('No patients found');
    process.exit(1);
  }

  // Get the owner profile
  const { data: profiles } = await supabase.from('profiles').select('id, role').eq('role', 'owner').limit(1);
  const owner = profiles?.[0];

  // Create a new visit via start_visit RPC
  console.log(`Creating visit for patient ${patient.full_name}...`);
  const { data: visitId, error: rpcError } = await supabase.rpc('start_visit', {
    p_patient_id: patient.id,
    p_reason: 'Test queue visit',
    p_user_id: owner?.id,
  });

  if (rpcError) {
    console.error('start_visit error:', rpcError.message);
    process.exit(1);
  }

  console.log(`start_visit returned visitId: ${visitId}`);

  // Immediately check if the visit exists
  const { data: checkVisit, error: checkError } = await supabase
    .from('visits')
    .select('id, patient_id, reason, status, created_at')
    .eq('id', visitId)
    .single();

  if (checkError) {
    console.error('Visit NOT found immediately after creation:', checkError.message);
  } else {
    console.log(`Visit confirmed in DB:`, checkVisit);
  }

  // Now fetch the queue
  const { data: queue, error: qError } = await supabase
    .from('visits')
    .select('*, patients(*)')
    .order('created_at', { ascending: true });

  if (qError) {
    console.error('queue fetch error:', qError.message);
    process.exit(1);
  }

  const newVisit = queue.find(v => v.id === visitId);
  console.log(`\nQueue has ${queue.length} visits total`);
  console.log(`New visit in queue: ${newVisit ? 'YES' : 'NO'}`);

  // Also check without patients join
  const { data: queue2 } = await supabase
    .from('visits')
    .select('id, status, created_at, patient_id')
    .order('created_at', { ascending: true });
  const newVisit2 = queue2?.find(v => v.id === visitId);
  console.log(`New visit in queue (no patients join): ${newVisit2 ? 'YES' : 'NO'}`);

  // Clean up
  await supabase.from('visits').delete().eq('id', visitId);
  console.log('\nTest visit cleaned up.');
}

main().catch(err => { console.error('FATAL:', err); process.exit(1); });
