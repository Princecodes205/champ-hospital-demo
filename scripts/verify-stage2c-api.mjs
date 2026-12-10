import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';

dotenv.config({ path: new URL('../.env', import.meta.url).pathname });

const SUPABASE_URL = process.env.VITE_SUPABASE_URL;
const SERVICE_ROLE = process.env.SUPABASE_SERVICE_ROLE_KEY;
const ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY;

if (!SUPABASE_URL || !SERVICE_ROLE || !ANON_KEY) {
  console.error('Missing VITE_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, or VITE_SUPABASE_ANON_KEY in .env');
  process.exit(1);
}

// Role credentials: set as env vars (OWNER_EMAIL etc.) or pass as CLI args (OWNER_EMAIL=...).
const env = (name) => process.env[name] || process.argv.find(a => a.startsWith(`${name}=`))?.split('=', 2)[1];
const OWNER_EMAIL = env('OWNER_EMAIL');
const OWNER_PASS = env('OWNER_PASS');
const DOCTOR_EMAIL = env('DOCTOR_EMAIL');
const DOCTOR_PASS = env('DOCTOR_PASS');
const NURSE_EMAIL = env('NURSE_EMAIL');
const NURSE_PASS = env('NURSE_PASS');
const PHARMACIST_EMAIL = env('PHARMACIST_EMAIL');
const PHARMACIST_PASS = env('PHARMACIST_PASS');

const service = createClient(SUPABASE_URL, SERVICE_ROLE, { auth: { persistSession: false } });

let passes = 0;
let fails = 0;
const results = [];

function check(name, cond, extra = '') {
  const ok = Boolean(cond);
  if (ok) passes++; else fails++;
  results.push(`${ok ? 'PASS' : 'FAIL'} — ${name}${extra ? ' | ' + extra : ''}`);
}

async function signInAs(email, pass) {
  const c = createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false } });
  const { data, error } = await c.auth.signInWithPassword({ email, password: pass });
  if (error) throw new Error(`sign in ${email}: ${error.message}`);
  return c; // client has the session stored, so auth.uid() works in RPCs
}

const rpc = async (client, fn, params) => {
  const { data, error } = await client.rpc(fn, params);
  if (error) throw new Error(error.message);
  return data;
};

async function main() {
  console.log('========================================');
  console.log('Stage 2C — API-level verification');
  console.log('========================================\n');

  // ------------------------------------------------------------------
  // 0. Sanity: migrations applied (functions/tables reachable via API)
  // ------------------------------------------------------------------
  const { data: arcc, error: eArc } = await service.from('admission_rate_changes').select('id').limit(1);
  check('admission_rate_changes table exists (readable by service role)', !eArc, eArc?.message);

  // If billable_days RPC works, migrations 0018-0020 are applied.
  try {
    await rpc(service, 'billable_days', { p_admitted_at: '2026-11-24T14:32:00+01:00', p_end_at: '2026-11-24T14:32:00+01:00', p_rule: 'calendar_days' });
    check('billable_days RPC reachable (migrations applied)', true);
  } catch (err) {
    check('billable_days RPC reachable (migrations applied)', false, err.message);
  }

  // ------------------------------------------------------------------
  // Sign in roles (required for RPC role checks)
  // ------------------------------------------------------------------
  let owner, doctor, nurse, pharmacist;
  try {
    if (OWNER_EMAIL && OWNER_PASS) owner = await signInAs(OWNER_EMAIL, OWNER_PASS);
    if (DOCTOR_EMAIL && DOCTOR_PASS) doctor = await signInAs(DOCTOR_EMAIL, DOCTOR_PASS);
    if (NURSE_EMAIL && NURSE_PASS) nurse = await signInAs(NURSE_EMAIL, NURSE_PASS);
    if (PHARMACIST_EMAIL && PHARMACIST_PASS) pharmacist = await signInAs(PHARMACIST_EMAIL, PHARMACIST_PASS);
  } catch (err) {
    console.error('Sign-in failed:', err.message);
    console.error('Tip: set OWNER_EMAIL/OWNER_PASS/DOCTOR_EMAIL/DOCTOR_PASS/etc. in .env or pass as CLI args.');
    process.exit(1);
  }

  // ------------------------------------------------------------------
  // Helpers
  // ------------------------------------------------------------------
  const overnight = { start: '2026-11-24T14:32:00+01:00', end: '2026-11-26T10:15:00+01:00' };

  const { data: admittedVisits } = await service
    .from('visits')
    .select('*')
    .eq('status', 'admitted')
    .not('admission_service_id', 'is', null)
    .limit(5);
  const { data: completedVisits } = await service.from('visits').select('*').eq('status', 'completed').limit(5);
  const { data: services } = await service.from('services').select('*').eq('is_admission_fee', true).eq('is_active', true);

  const doctorProfile = doctor
    ? (await service.from('profiles').select('id').eq('role', 'doctor').single()).data
    : null;

  // ------------------------------------------------------------------
  // 1. billable_days — all three rules; same-day = 1; spec example
  // ------------------------------------------------------------------
  const sameDay = '2026-11-24T14:32:00+01:00';

  let d = await rpc(owner || service, 'billable_days', { p_admitted_at: sameDay, p_end_at: sameDay, p_rule: 'calendar_days' });
  check('billable_days calendar_days same-day = 1', d === 1, `got ${d}`);

  d = await rpc(owner || service, 'billable_days', { p_admitted_at: sameDay, p_end_at: sameDay, p_rule: 'elapsed_24h' });
  check('billable_days elapsed_24h same-day = 1', d === 1, `got ${d}`);

  d = await rpc(owner || service, 'billable_days', { p_admitted_at: sameDay, p_end_at: sameDay, p_rule: 'nights' });
  check('billable_days nights same-day = 1', d === 1, `got ${d}`);

  d = await rpc(owner || service, 'billable_days', { p_admitted_at: overnight.start, p_end_at: overnight.end, p_rule: 'calendar_days' });
  check('billable_days calendar_days spec example = 3 (24 Nov 2:32pm → 26 Nov 10:15am)', d === 3, `got ${d}`);

  d = await rpc(owner || service, 'billable_days', { p_admitted_at: overnight.start, p_end_at: overnight.end, p_rule: 'elapsed_24h' });
  check('billable_days elapsed_24h spec example = 2', d === 2, `got ${d}`);

  d = await rpc(owner || service, 'billable_days', { p_admitted_at: overnight.start, p_end_at: overnight.end, p_rule: 'nights' });
  check('billable_days nights spec example = 2', d === 2, `got ${d}`);

  // ------------------------------------------------------------------
  // 2. admission_charge — doctor/nurse/owner can call; pharmacist cannot
  // ------------------------------------------------------------------
  const admittedVisit = admittedVisits?.[0];
  const rpcFirst = async (client, fn, params) => {
    const data = await rpc(client, fn, params);
    return Array.isArray(data) ? data[0] : data;
  };

  if (admittedVisit && owner) {
    const charge = await rpcFirst(owner, 'admission_charge', { p_visit_id: admittedVisit.id });
    check('admission_charge returns data for owner', !!charge && charge.billable_days >= 1, JSON.stringify(charge));
    check('admission_charge total = days × rate', charge && charge.total_naira === charge.billable_days * charge.rate_naira, `days=${charge?.billable_days} rate=${charge?.rate_naira} total=${charge?.total_naira}`);
  }

  if (admittedVisit && doctor) {
    const charge = await rpcFirst(doctor, 'admission_charge', { p_visit_id: admittedVisit.id });
    check('admission_charge callable by doctor', !!charge, charge === null ? 'null' : JSON.stringify(charge));
  }

  if (admittedVisit && nurse) {
    const charge = await rpcFirst(nurse, 'admission_charge', { p_visit_id: admittedVisit.id });
    check('admission_charge callable by nurse', !!charge, charge === null ? 'null' : JSON.stringify(charge));
  }

  if (admittedVisit && pharmacist) {
    try {
      await rpc(pharmacist, 'admission_charge', { p_visit_id: admittedVisit.id });
      check('admission_charge REJECTED by pharmacist', false, 'unexpectedly allowed');
    } catch (err) {
      check('admission_charge REJECTED by pharmacist', true, err.message);
    }
  }

  // ------------------------------------------------------------------
  // 3. override_admission_rate — owner only, while admitted, reason required
  // ------------------------------------------------------------------
  if (admittedVisit && owner) {
    const originalRate = admittedVisit.admission_rate_naira;
    const newRate = originalRate + 1000;

    try {
      await rpc(owner, 'override_admission_rate', { p_visit_id: admittedVisit.id, p_new_rate_naira: newRate, p_reason: '' });
      check('override_admission_rate rejects empty reason', false, 'unexpectedly allowed');
    } catch (err) {
      check('override_admission_rate rejects empty reason', true, err.message);
    }

    const change = await rpc(owner, 'override_admission_rate', { p_visit_id: admittedVisit.id, p_new_rate_naira: newRate, p_reason: 'Verification override.' });
    check('override_admission_rate records change', change.new_rate_naira === newRate && change.old_rate_naira === originalRate, JSON.stringify(change));

    const { data: vAfter } = await service.from('visits').select('admission_rate_naira').eq('id', admittedVisit.id).single();
    check('visit frozen rate updated to new rate', vAfter.admission_rate_naira === newRate, `got ${vAfter.admission_rate_naira}`);

    const discharged = completedVisits?.find(v => v.admitted_at);
    if (discharged) {
      try {
        await rpc(owner, 'override_admission_rate', { p_visit_id: discharged.id, p_new_rate_naira: 9999, p_reason: 'Should fail' });
        check('override_admission_rate rejects discharged visit', false, 'unexpectedly allowed');
      } catch (err) {
        check('override_admission_rate rejects discharged visit', true, err.message);
      }
    }
  }

  if (admittedVisit && doctor) {
    try {
      await rpc(doctor, 'override_admission_rate', { p_visit_id: admittedVisit.id, p_new_rate_naira: 5000, p_reason: 'doctor override' });
      check('override_admission_rate REJECTED by doctor', false, 'unexpectedly allowed');
    } catch (err) {
      check('override_admission_rate REJECTED by doctor', true, err.message);
    }
  }

  if (admittedVisit && nurse) {
    try {
      await rpc(nurse, 'override_admission_rate', { p_visit_id: admittedVisit.id, p_new_rate_naira: 5000, p_reason: 'nurse override' });
      check('override_admission_rate REJECTED by nurse', false, 'unexpectedly allowed');
    } catch (err) {
      check('override_admission_rate REJECTED by nurse', true, err.message);
    }
  }

  // ------------------------------------------------------------------
  // 4. add_visit_charge rejects admission services
  // ------------------------------------------------------------------
  const admissionService = services?.[0];
  const testVisit = admittedVisits?.[0] || completedVisits?.[0];
  if (admissionService && testVisit && owner) {
    try {
      await rpc(owner, 'add_visit_charge', { p_visit_id: testVisit.id, p_service_id: admissionService.id, p_quantity: 1 });
      check('add_visit_charge rejects admission services', false, 'unexpectedly allowed');
    } catch (err) {
      check('add_visit_charge rejects admission services', true, err.message);
    }
  }

  // ------------------------------------------------------------------
  // 5. complete_visit rejects 'admitted' visits
  // ------------------------------------------------------------------
  if (admittedVisit && doctor && doctorProfile) {
    try {
      await rpc(doctor, 'complete_visit', {
        p_visit_id: admittedVisit.id,
        p_history: '', p_examination: '', p_diagnosis: '', p_plan: '',
        p_doctor_id: doctorProfile.id,
        p_prescriptions: [],
      });
      check('complete_visit rejects admitted visit', false, 'unexpectedly allowed');
    } catch (err) {
      check('complete_visit rejects admitted visit', true, err.message);
    }
  }

  // ------------------------------------------------------------------
  // 6. Service price change after admission does NOT alter frozen rate
  // ------------------------------------------------------------------
  if (admittedVisit && owner) {
    const before = await service.from('visits').select('admission_rate_naira').eq('id', admittedVisit.id).single();
    const svc = admittedVisit.admission_service_id;
    if (svc) {
      await service.from('services').update({ unit_price_naira: 999999 }).eq('id', svc);
      const after = await service.from('visits').select('admission_rate_naira').eq('id', admittedVisit.id).single();
      check('frozen rate unchanged after service price change', after.data.admission_rate_naira === before.data.admission_rate_naira, `before=${before.data.admission_rate_naira} after=${after.data.admission_rate_naira}`);
      const orig = services?.find(s => s.id === svc)?.unit_price_naira;
      if (orig !== undefined) await service.from('services').update({ unit_price_naira: orig }).eq('id', svc);
    }
  }

  // ------------------------------------------------------------------
  // 7. Discharge creates exactly one admission invoice line = days × rate; idempotent
  // ------------------------------------------------------------------
  if (admittedVisit && doctor && doctorProfile) {
    // Ensure the visit has an invoice (discharge_visit adds the admission line to
    // the existing invoice). Create one if the seed inserted the visit directly.
    let { data: inv } = await service.from('invoices').select('id').eq('visit_id', admittedVisit.id).maybeSingle();
    if (!inv) {
      const chargePreview = await rpc(doctor, 'admission_charge', { p_visit_id: admittedVisit.id });
      const { data: newInv } = await service.from('invoices').insert({
        patient_id: admittedVisit.patient_id,
        visit_id: admittedVisit.id,
        invoice_number: 'INV-TEST-' + admittedVisit.id.slice(0, 8),
        status: 'unpaid',
        subtotal_naira: chargePreview?.total_naira ?? 0,
        discount_naira: 0,
        total_naira: chargePreview?.total_naira ?? 0,
        amount_paid_naira: 0,
        created_by: doctorProfile.id,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }).select().single();
      inv = newInv;
    }

    const charge = await rpcFirst(doctor, 'admission_charge', { p_visit_id: admittedVisit.id });
    await rpc(doctor, 'discharge_visit', { p_visit_id: admittedVisit.id, p_user_id: doctorProfile.id });

    const { data: invAfter } = await service.from('invoices').select('id').eq('visit_id', admittedVisit.id).maybeSingle();
    const linesAfter = invAfter ? (await service.from('invoice_items').select('source, quantity, unit_price_naira, line_total_naira').eq('invoice_id', invAfter.id)).data : [];
    const admissionLines = linesAfter.filter(l => l.source === 'admission');
    const visitAfter = await service.from('visits').select('status, billable_days, admission_charge_naira, discharged_at').eq('id', admittedVisit.id).single();

    check('discharge sets visit status to completed', visitAfter.data.status === 'completed', `got ${visitAfter.data.status}`);
    check('discharge sets discharged_at', !!visitAfter.data.discharged_at);
    check('exactly one admission line after discharge', admissionLines.length === 1, `got ${admissionLines.length} admission lines`);
    if (admissionLines.length === 1 && charge) {
      check('admission line total = days × rate', admissionLines[0].line_total_naira === charge.total_naira, `line=${admissionLines[0].line_total_naira} charge=${charge.total_naira}`);
      check('admission line qty = billable days', admissionLines[0].quantity === charge.billable_days, `qty=${admissionLines[0].quantity} days=${charge.billable_days}`);
    }
    check('visit billable_days stored', visitAfter.data.billable_days === charge?.billable_days, `stored=${visitAfter.data.billable_days} charge=${charge?.billable_days}`);
    check('visit admission_charge_naira stored', visitAfter.data.admission_charge_naira === charge?.total_naira, `stored=${visitAfter.data.admission_charge_naira} total=${charge?.total_naira}`);

    // Idempotency: discharge again → no duplicate line
    try {
      await rpc(doctor, 'discharge_visit', { p_visit_id: admittedVisit.id, p_user_id: doctorProfile.id });
    } catch (err) {
      // expected: already completed
    }
    const linesAfter2 = invAfter ? (await service.from('invoice_items').select('source').eq('invoice_id', invAfter.id)).data : [];
    const admissionLines2 = linesAfter2.filter(l => l.source === 'admission');
    check('double discharge creates no duplicate admission line', admissionLines2.length === 1, `got ${admissionLines2.length} admission lines`);
  }

  // ------------------------------------------------------------------
  // 8. Invoice totals = sum of lines − discount
  // ------------------------------------------------------------------
  const { data: invoices } = await service.from('invoices').select('id, subtotal_naira, discount_naira, total_naira').limit(20);
  for (const inv of invoices || []) {
    const { data: items } = await service.from('invoice_items').select('line_total_naira').eq('invoice_id', inv.id);
    const sum = (items || []).reduce((a, b) => a + (b.line_total_naira || 0), 0);
    const expected = sum - (inv.discount_naira || 0);
    check(`invoice ${inv.id} total = sum(lines) − discount`, inv.total_naira === expected, `total=${inv.total_naira} expected=${expected}`);
  }

  // ------------------------------------------------------------------
  // Report
  // ------------------------------------------------------------------
  console.log('\n========================================');
  console.log(`RESULTS: ${passes} passed, ${fails} failed`);
  console.log('========================================\n');
  results.forEach(r => console.log(r));
  console.log(`\n${fails === 0 ? 'ALL CHECKS PASSED' : `${fails} CHECK(S) FAILED`}\n`);
  process.exit(fails === 0 ? 0 : 1);
}

main().catch(err => { console.error('FATAL:', err); process.exit(1); });
