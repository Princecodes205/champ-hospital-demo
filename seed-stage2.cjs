const { createClient } = require("@supabase/supabase-js");
require("dotenv").config();

const supabase = createClient(
  process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function seed() {
  console.log("🚀 Starting Resilient Stage 2 Seed...");

  // 1. Seed Drug Catalog
  const drugs = [
    {
      name: "Paracetamol",
      strength: "500mg",
      form: "Tablet",
      unit_price_naira: 500,
    },
    {
      name: "Amoxicillin",
      strength: "500mg",
      form: "Capsule",
      unit_price_naira: 1200,
    },
    {
      name: "Metformin",
      strength: "500mg",
      form: "Tablet",
      unit_price_naira: 800,
    },
    {
      name: "Amlodipine",
      strength: "5mg",
      form: "Tablet",
      unit_price_naira: 600,
    },
    {
      name: "Atorvastatin",
      strength: "20mg",
      form: "Tablet",
      unit_price_naira: 1500,
    },
    {
      name: "Omeprazole",
      strength: "20mg",
      form: "Capsule",
      unit_price_naira: 700,
    },
    {
      name: "Salbutamol",
      strength: "100mcg",
      form: "Inhaler",
      unit_price_naira: 3000,
    },
    {
      name: "Diclofenac",
      strength: "50mg",
      form: "Tablet",
      unit_price_naira: 400,
    },
    {
      name: "Cetirizine",
      strength: "10mg",
      form: "Tablet",
      unit_price_naira: 300,
    },
    {
      name: "Ibuprofen",
      strength: "400mg",
      form: "Tablet",
      unit_price_naira: 450,
    },
    {
      name: "Albendazole",
      strength: "400mg",
      form: "Tablet",
      unit_price_naira: 200,
    },
    {
      name: "Glibenclamide",
      strength: "5mg",
      form: "Tablet",
      unit_price_naira: 500,
    },
    {
      name: "Hydrochlorothiazide",
      strength: "25mg",
      form: "Tablet",
      unit_price_naira: 300,
    },
    {
      name: "Loperamide",
      strength: "2mg",
      form: "Capsule",
      unit_price_naira: 250,
    },
    {
      name: "Prednisolone",
      strength: "5mg",
      form: "Tablet",
      unit_price_naira: 350,
    },
    {
      name: "Azithromycin",
      strength: "500mg",
      form: "Tablet",
      unit_price_naira: 2000,
    },
    {
      name: "Ciprofloxacin",
      strength: "500mg",
      form: "Tablet",
      unit_price_naira: 1800,
    },
    {
      name: "Fluconazole",
      strength: "150mg",
      form: "Capsule",
      unit_price_naira: 1100,
    },
    {
      name: "Lansoprazole",
      strength: "30mg",
      form: "Capsule",
      unit_price_naira: 900,
    },
    {
      name: "Furosemide",
      strength: "40mg",
      form: "Tablet",
      unit_price_naira: 300,
    },
  ];

  console.log("Seeding drugs...");
  for (const drug of drugs) {
    await supabase.from("drugs").upsert(
      {
        name: drug.name,
        strength: drug.strength,
        form: drug.form,
        unit_price_naira: drug.unit_price_naira,
      },
      { onConflict: "name" },
    );
    await sleep(50);
  }

  // 2. Seed Fake Patients
  const firstNames = [
    "Chidi",
    "Amaka",
    "Olumide",
    "Zainab",
    "Emeka",
    "Blessing",
    "Tunde",
    "Fatima",
    "Nneka",
    "Kelechi",
  ];
  const lastNames = [
    "Okoro",
    "Adeyemi",
    "Bello",
    "Nwosu",
    "Eze",
    "Okonkwo",
    "Obi",
    "Yusuf",
    "Ibrahim",
    "Danjuma",
  ];

  console.log("Seeding patients...");
  for (let i = 1; i <= 40; i++) {
    const fn = firstNames[Math.floor(Math.random() * firstNames.length)];
    const ln = lastNames[Math.floor(Math.random() * lastNames.length)];
    const phone = `080${Math.floor(10000000 + Math.random() * 90000000)}`;

    const patient = {
      patient_number: `PT-${String(i).padStart(6, "0")}`,
      full_name: `${fn} ${ln}`,
      sex: i % 2 === 0 ? "Male" : "Female",
      date_of_birth: new Date(
        1950 + Math.random() * 50,
        Math.floor(Math.random() * 12),
        Math.floor(Math.random() * 28),
      )
        .toISOString()
        .split("T")[0],
      phone: phone,
      next_of_kin_name: `${firstNames[Math.floor(Math.random() * firstNames.length)]} ${lastNames[Math.floor(Math.random() * lastNames.length)]}`,
      next_of_kin_phone: `080${Math.floor(10000000 + Math.random() * 90000000)}`,
      blood_group: ["A+", "B+", "O+", "AB+", "O-"][
        Math.floor(Math.random() * 5)
      ],
      past_medical_history:
        i % 4 === 0
          ? "Hypertension (diagnosed 2018), Type 2 Diabetes"
          : i % 4 === 1
            ? "Seasonal allergies, no known drug allergies"
            : i % 4 === 2
              ? "Previous appendectomy (2010)"
              : null,
    };

    await supabase
      .from("patients")
      .upsert(patient, { onConflict: "patient_number" });
    await sleep(50);
  }

  const { data: insertedPatients } = await supabase.from("patients").select();
  if (!insertedPatients) {
    console.error("Failed to fetch patients after seeding.");
    return;
  }

  // 3. Seed Visits
  console.log("Seeding visits...");
  const { data: staff } = await supabase
    .from("profiles")
    .select("id, role")
    .eq("is_active", true);
  const doctors = staff.filter((s) => s.role === "doctor");
  const nurses = staff.filter((s) => s.role === "nurse");

  if (!doctors.length || !nurses.length) {
    console.error("❌ Need at least one doctor and one nurse to seed visits!");
    return;
  }

  for (const patient of insertedPatients) {
    const visitCount = Math.floor(Math.random() * 3) + 1;
    for (let j = 0; j < visitCount; j++) {
      const status = [
        "waiting_triage",
        "waiting_doctor",
        "in_consultation",
        "completed",
        "cancelled",
        "admitted",
      ][Math.floor(Math.random() * 6)];
      const created_at = new Date();
      created_at.setDate(created_at.getDate() - Math.floor(Math.random() * 14));

      const visitInsert = {
        patient_id: patient.id,
        status: status,
        reason: "General checkup",
        created_by: nurses[0].id,
        created_at: created_at.toISOString(),
        assigned_doctor_id: status === "completed" || status === "admitted" ? doctors[0].id : null,
      };

      // Admitted visits carry admission timestamp and ward.
      if (status === "admitted") {
        visitInsert.admitted_at = created_at.toISOString();
        visitInsert.ward = "Ward A";
      }

      const { data: visit, error: vError } = await supabase
        .from("visits")
        .insert(visitInsert)
        .select()
        .single();

      if (vError) {
        console.error(
          `Error inserting visit for ${patient.patient_number}:`,
          vError.message,
        );
        continue;
      }

      if (visit && status === "completed") {
        await supabase.from("vitals").insert({
          visit_id: visit.id,
          temperature_c: 36.5 + Math.random(),
          bp_systolic: 110 + Math.floor(Math.random() * 30),
          bp_diastolic: 70 + Math.floor(Math.random() * 20),
          pulse_bpm: 60 + Math.floor(Math.random() * 40),
          spo2_percent: 95 + Math.floor(Math.random() * 5),
          weight_kg: 60 + Math.random() * 40,
          height_cm: 160 + Math.random() * 20,
          recorded_by: nurses[0].id,
        });
        await supabase.from("consultations").insert({
          visit_id: visit.id,
          history: "Patient reports mild fever",
          examination: "Lungs clear, Heart sounds normal",
          diagnosis: "Common Cold",
          plan: "Rest and hydration",
          doctor_id: doctors[0].id,
        });
      }
      await sleep(50);
    }
  }

  // 3b. Seed Services (service catalog) — idempotent by name.
  // Exactly one active visit fee (consultation fee).
  console.log("Seeding services...");
  const services = [
    { name: "Consultation Fee", unit_price_naira: 5000, is_visit_fee: true, is_active: true },
    { name: "Injection", unit_price_naira: 2000, is_visit_fee: false, is_active: true },
    { name: "Wound Dressing", unit_price_naira: 3000, is_visit_fee: false, is_active: true },
    { name: "Laboratory Test", unit_price_naira: 4000, is_visit_fee: false, is_active: true },
    { name: "ECG", unit_price_naira: 6000, is_visit_fee: false, is_active: true },
    { name: "Scan / Ultrasound", unit_price_naira: 12000, is_visit_fee: false, is_active: true },
    { name: "Minor Surgery", unit_price_naira: 25000, is_visit_fee: false, is_active: true },
    { name: "IV Fluid", unit_price_naira: 7000, is_visit_fee: false, is_active: true },
    { name: "X-Ray", unit_price_naira: 8000, is_visit_fee: false, is_active: true },
    { name: "Pharmacy Dispensing", unit_price_naira: 3500, is_visit_fee: false, is_active: true },
  ];
  for (const svc of services) {
    await supabase.from("services").upsert(
      {
        name: svc.name,
        unit_price_naira: svc.unit_price_naira,
        is_visit_fee: svc.is_visit_fee,
        is_active: svc.is_active,
      },
      { onConflict: "name" },
    );
    await sleep(50);
  }

  // 3c. Seed Hospital Settings (single row) — idempotent.
  console.log("Seeding hospital settings...");
  await supabase.from("hospital_settings").upsert(
    {
      name: "Champ Hospital",
      address: "123 Medical Street, Lagos, Nigeria",
      phone: "0800 000 0000",
      receipt_footer: "Thank you for visiting Champ Hospital",
    },
    { onConflict: "id" },
  );

  // 4. Seed Billing (idempotent)
  // Business rule: every invoice is paid in full in a single payment.
  // Every invoice is settled in one payment; there are no balances or deposits.
  console.log("Seeding invoices and payments...");
  const { data: allPatients } = await supabase.from("patients").select("id, patient_number");
  const { data: allVisits } = await supabase
    .from("visits")
    .select("id, patient_id, status")
    .eq("status", "completed");
  const { data: allProfiles } = await supabase.from("profiles").select("id, role");
  const owner = allProfiles?.find(p => p.role === "owner");
  const nurse = allProfiles?.find(p => p.role === "nurse");

  if (allPatients && allVisits && owner && nurse) {
    // Pick a few completed visits to invoice.
    const visitsToInvoice = allVisits.slice(0, 6);

    for (let i = 0; i < visitsToInvoice.length; i++) {
      const visit = visitsToInvoice[i];
      const patient = allPatients.find(p => p.id === visit.patient_id);
      if (!patient) continue;

      const invoiceNumber = `INV-${String(i + 1).padStart(6, "0")}`;
      const createdAt = new Date();
      createdAt.setDate(createdAt.getDate() - (i + 1));

      // Upsert invoice idempotently by invoice_number.
      const { data: invoice, error: invError } = await supabase
        .from("invoices")
        .upsert(
          {
            invoice_number: invoiceNumber,
            patient_id: patient.id,
            visit_id: visit.id,
            status: i === 5 ? "void" : i % 2 === 0 ? "unpaid" : "paid",
            subtotal_naira: 5000,
            discount_naira: i === 2 ? 1000 : 0, // a few with a discount
            total_naira: i === 2 ? 4000 : 5000,
            amount_paid_naira: i % 2 === 0 || i === 5 ? 0 : 5000,
            paid_at: i % 2 === 1 ? createdAt.toISOString() : null,
            paid_by: i % 2 === 1 ? nurse.id : null,
            created_by: nurse.id,
            created_at: createdAt.toISOString(),
            updated_at: createdAt.toISOString(),
            ...(i === 5
              ? {
                  voided_at: createdAt.toISOString(),
                  voided_reason: "Duplicate invoice - cancelled in error.",
                  voided_by: owner.id,
                }
              : {}),
          },
          { onConflict: "invoice_number" },
        )
        .select()
        .single();

      if (invError) {
        console.error(`Error seeding invoice ${invoiceNumber}:`, invError.message);
        continue;
      }

      // Add a single line item (idempotent: delete existing first).
      await supabase.from("invoice_items").delete().eq("invoice_id", invoice.id);
      await supabase.from("invoice_items").insert({
        invoice_id: invoice.id,
        description: "Consultation fee",
        quantity: 1,
        unit_price_naira: i === 2 ? 5000 : 5000,
        line_total_naira: i === 2 ? 5000 : 5000,
      });

      // For paid invoices, create exactly one payment (idempotent by idempotency key).
      if (invoice.status === "paid" && i % 2 === 1) {
        const methods = ["cash", "transfer", "pos"];
        const method = methods[i % methods.length];
        await supabase.from("payments").delete().eq("invoice_id", invoice.id);
        await supabase.from("payments").insert({
          invoice_id: invoice.id,
          amount_naira: invoice.total_naira,
          method: method,
          reference: `REF-${invoiceNumber}-${method}`,
          idempotency_key: `seed-${invoiceNumber}`,
          reversed: false,
          created_by: nurse.id,
          created_at: createdAt.toISOString(),
        });
      }

      // For void invoices, ensure no payment exists.
      if (invoice.status === "void") {
        await supabase.from("payments").delete().eq("invoice_id", invoice.id);
      }
    }
  }

  console.log("✅ Stage 2 Seeding completed successfully!");
}

seed().catch(console.error);
