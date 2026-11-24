const { createClient } = require("@supabase/supabase-js");
require("dotenv").config();

const supabase = createClient(
  process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Today = 2026-11-13. 60 days from now = 2027-01-12.
// Expiry bands:
//   expired        -> before today
//   expiring soon  -> within 60 days (but in the future)
//   healthy        -> well in the future
const EXPIRED = "2026-09-30";            // already expired
const EXPIRING_1 = "2026-12-01";         // ~18 days -> expiring soon
const EXPIRING_2 = "2026-12-15";         // ~32 days -> expiring soon
const HEALTHY_1 = "2027-06-01";          // ~200 days
const HEALTHY_2 = "2027-12-01";          // ~383 days

const findDrug = (name, drugs) =>
  drugs.find((d) => d.name.toLowerCase() === name.toLowerCase());

async function seed() {
  console.log("🚀 Starting Stage 4 Pharmacy & Stock Seed (idempotent)...");

  // ── 1. Load reference data ───────────────────────────────────────────
  const { data: drugs, error: dErr } = await supabase
    .from("drugs")
    .select("id, name, unit_price_kobo, reorder_level")
    .order("name", { ascending: true });
  if (dErr || !drugs || drugs.length === 0) {
    console.error("❌ Cannot load drugs:", dErr?.message || "none found");
    console.error("   Run seed-stage2.cjs first, then apply migrations 0012-0014.");
    return;
  }
  console.log(`   Loaded ${drugs.length} drugs.`);

  const { data: profiles } = await supabase.from("profiles").select("id, role, full_name");
  const owner = profiles?.find((p) => p.role === "owner");
  const pharmacist = profiles?.find((p) => p.role === "pharmacist");
  const actingPharmacist = pharmacist || owner;
  const actingOwner = owner || profiles?.[0];
  if (!actingOwner) {
    console.error("❌ No owner profile found to act as received_by.");
    return;
  }
  console.log(
    `   Staff: owner=${actingOwner.full_name} (${actingOwner.role}), pharmacist=${pharmacist ? pharmacist.full_name : "(none - migration 0012 pending)"}.`,
  );

  // ── 2. Reorder levels on drugs ───────────────────────────────────────
  // Goal surface: 3 drugs Low, 1 drug Out, rest in_stock (in stock_overview).
  // "Out"   = no batches and on_hand(0) <= reorder_level  -> 'out'
  // "Low"   = on_hand <= reorder_level (but > 0)          -> 'low'
  const p = findDrug("Paracetamol", drugs);
  if (p) {
    await supabase.from("drugs").update({ reorder_level: 50 }).eq("id", p.id);
    console.log(`   reorder_level Paracetamol=50 (-> out once no stock)`);
  }
  for (const name of ["Amoxicillin", "Metformin", "Amlodipine"]) {
    const d = findDrug(name, drugs);
    if (d) {
      await supabase.from("drugs").update({ reorder_level: 100 }).eq("id", d.id);
      console.log(`   reorder_level ${name}=100 (-> low once small stock)`);
    }
    await sleep(40);
  }

  // ── 3. Stock batches (idempotent by idempotency_key) ─────────────────
  // Delete any existing batch with this key, then re-insert with full qty.
  const batchPlan = [
    { drug: "Paracetamol", batch: "PCT-2027A", expiry: HEALTHY_1, qty: 200, cost: 250, supplier: "MediSupply Ltd" },
    { drug: "Amoxicillin", batch: "AMX-2027A", expiry: HEALTHY_1, qty: 150, cost: 600, supplier: "PharmaWest" },
    { drug: "Metformin", batch: "MET-2027A", expiry: HEALTHY_2, qty: 120, cost: 400, supplier: "MediSupply Ltd" },
    { drug: "Amlodipine", batch: "AML-2027A", expiry: HEALTHY_2, qty: 100, cost: 300, supplier: "PharmaWest" },
    { drug: "Atorvastatin", batch: "ATV-2026DEC", expiry: EXPIRING_1, qty: 80, cost: 750, supplier: "MediSupply Ltd" },
    { drug: "Cetirizine", batch: "CET-2026DEC", expiry: EXPIRING_2, qty: 60, cost: 150, supplier: "PharmaWest" },
    { drug: "Salbutamol", batch: "SAL-2026SEP", expiry: EXPIRED, qty: 40, cost: 1500, supplier: "MediSupply Ltd" },
    { drug: "Ibuprofen", batch: "IBU-2027A", expiry: HEALTHY_1, qty: 90, cost: 225, supplier: "PharmaWest" },
  ];

  console.log("   Seeding stock batches...");
  for (const b of batchPlan) {
    const d = findDrug(b.drug, drugs);
    if (!d) {
      console.warn(`   ⚠️  drug "${b.drug}" not found, skipping batch ${b.batch}.`);
      continue;
    }
    const idempotencyKey = `seed-batch-${b.batch}`;
    await supabase.from("stock_batches").delete().eq("idempotency_key", idempotencyKey);
    await sleep(40);

    const { error } = await supabase.from("stock_batches").insert({
      drug_id: d.id,
      batch_number: b.batch,
      expiry_date: b.expiry,
      quantity_received: b.qty,
      quantity_remaining: b.qty,
      unit_cost_kobo: b.cost,
      supplier: b.supplier,
      received_by: actingOwner.id,
      idempotency_key: idempotencyKey,
    });
    if (error) {
      console.warn(`   ⚠️  batch ${b.batch} (${b.drug}):`, error.message);
    } else {
      console.log(`   batch ${b.batch} (${b.drug}) qty=${b.qty} expiry=${b.expiry}`);
    }
    await sleep(40);
  }

  // ── 4. Dispensations for older paid visits ───────────────────────────
  // Paid visits that have prescription items get dispensations (FEFO stock deduction).
  // Idempotent per prescription_item (skip if a dispensation already exists).
  console.log("   Seeding dispensations for paid visits...");
  const { data: paidInvoices } = await supabase
    .from("invoices")
    .select("id, visit_id, patient_id, status")
    .eq("status", "paid");

  let dispensedCount = 0;
  if (paidInvoices && paidInvoices.length) {
    for (const inv of paidInvoices) {
      const { data: pis } = await supabase
        .from("prescription_items")
        .select("id, drug_id, quantity")
        .eq("visit_id", inv.visit_id);

      if (!pis || pis.length === 0) continue;

      for (const pi of pis) {
        // Idempotency: skip if a dispensation already exists for this prescription item.
        const { data: hasDisp, error: dCheckErr } = await supabase
          .from("dispensations")
          .select("id")
          .eq("prescription_item_id", pi.id)
          .limit(1);
        if (dCheckErr) {
          console.warn(`   ⚠️  dispensation check for ${pi.id.slice(0, 8)}:`, dCheckErr.message);
          continue;
        }
        if (hasDisp && hasDisp.length > 0) continue;

        // Stock available (non-expired, remaining > 0), FEFO order.
        const today = new Date().toISOString().slice(0, 10);
        const { data: batches } = await supabase
          .from("stock_batches")
          .select("id, quantity_remaining, expiry_date")
          .eq("drug_id", pi.drug_id)
          .gt("quantity_remaining", 0)
          .gt("expiry_date", today)
          .order("expiry_date", { ascending: true });

        if (!batches || batches.length === 0) {
          console.warn(
            `   ⚠️  no stock for drug ${pi.drug_id.slice(0, 8)} on visit ${inv.visit_id.slice(0, 8)}, skipping dispensation.`,
          );
          continue;
        }

        const totalAvailable = batches.reduce((sum, b) => sum + b.quantity_remaining, 0);
        if (totalAvailable < pi.quantity) {
          console.warn(
            `   ⚠️  insufficient stock (${totalAvailable} < ${pi.quantity}) for drug ${pi.drug_id.slice(0, 8)} on visit ${inv.visit_id.slice(0, 8)}, skipping.`,
          );
          continue;
        }

        // Deduct FEFO across batches.
        let needed = pi.quantity;
        for (const batch of batches) {
          if (needed <= 0) break;
          const deduct = Math.min(batch.quantity_remaining, needed);
          await supabase
            .from("stock_batches")
            .update({ quantity_remaining: batch.quantity_remaining - deduct })
            .eq("id", batch.id);
          needed -= deduct;
          await sleep(30);
        }

        const { error: dErr2 } = await supabase.from("dispensations").insert({
          prescription_item_id: pi.id,
          quantity: pi.quantity,
          dispensed_by: actingPharmacist ? actingPharmacist.id : actingOwner.id,
        });
        if (dErr2) {
          console.warn(`   ⚠️  dispensation for prescription ${pi.id.slice(0, 8)}:`, dErr2.message);
        } else {
          dispensedCount++;
          console.log(`   dispensed visit ${inv.visit_id.slice(0, 8)} drug ${pi.drug_id.slice(0, 4)} qty=${pi.quantity}`);
        }
        await sleep(50);
      }
    }
  }
  console.log(`   ${dispensedCount} dispensation(s) created.`);

  // ── 5. Visits ready for the pharmacy queue ───────────────────────────
  // Queue-ready = completed visit whose invoice is paid. Mark payment_status
  // (column added by migration 0013) so pharmacy_queue() returns them.
  console.log("   Marking visits for the pharmacy queue...");
  let queueCount = 0;
  if (paidInvoices && paidInvoices.length) {
    for (const inv of paidInvoices) {
      const { error } = await supabase
        .from("visits")
        .update({ payment_status: "paid", updated_at: new Date().toISOString() })
        .eq("id", inv.visit_id);
      if (error) console.warn(`   ⚠️  payment_status visit ${inv.visit_id.slice(0, 8)}:`, error.message);
      else queueCount++;
      await sleep(40);
    }
  }
  console.log(`   ${queueCount} visit(s) marked paid for the queue.`);

  // ── 6. Summary ───────────────────────────────────────────────────────
  const { data: sb } = await supabase.from("stock_batches").select("id", { head: true });
  const { data: ds } = await supabase.from("dispensations").select("id", { head: true });
  console.log("\n✅ Stage 4 seed complete.");
  console.log(`   stock_batches rows: ${sb ? sb.length : 0}`);
  console.log(`   dispensations rows: ${ds ? ds.length : 0}`);
  console.log(`   dispensations created this run: ${dispensedCount}`);
  console.log("\n   Note: pharmacy functions (receive_stock, dispense_item, …) require migrations 0013/0014");
  console.log("   to be applied via the Supabase SQL editor before they can be called.");
}

seed().catch((err) => {
  console.error("❌ Seed failed:", err);
  process.exit(1);
});
