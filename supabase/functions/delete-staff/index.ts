// @ts-ignore - Edge Function runs in Deno, esm.sh import resolved at deploy time
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  json,
  log,
  optionsResponse,
  verifyOwner,
  HttpError,
} from "../_shared/mod.ts";

Deno.serve(async (req) => {
  const fn = "delete-staff";

  if (req.method === "OPTIONS") {
    return optionsResponse(req);
  }
  if (req.method !== "POST") {
    log(fn, 405, "METHOD_NOT_ALLOWED");
    return json({ error: "Method not allowed." }, 405);
  }

  let body: { userId?: string };
  try {
    body = await req.json();
  } catch {
    log(fn, 400, "INVALID_REQUEST_BODY");
    return json({ error: "Invalid request body." }, 400);
  }

  const { userId } = body;

  if (!userId || typeof userId !== "string") {
    log(fn, 400, "MISSING_REQUIRED_FIELDS");
    return json({ error: "User id is required." }, 400);
  }

  const serviceClient = createClient(
    // @ts-ignore - Deno env available at Edge Function runtime
    Deno.env.get("SUPABASE_URL") || "",
    // @ts-ignore
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "",
  );

  // Verify the caller is an active owner (shared helper, sole gatekeeper —
  // identical to create-staff).
  let callerUserId: string;
  try {
    callerUserId = await verifyOwner(req, serviceClient);
  } catch (err) {
    if (err instanceof HttpError) {
      log(fn, err.status, err.code);
      return json({ error: err.message }, err.status);
    }
    log(fn, 500, "OWNER_CHECK_FAILED");
    return json({ error: "Owner check failed." }, 500);
  }

  // Owner cannot delete their own account.
  if (userId === callerUserId) {
    log(fn, 403, "SELF_DELETE", req, { userId });
    return json({ error: "You cannot delete your own account." }, 403);
  }

  const { data: targetProfile, error: targetError } = await serviceClient
    .from("profiles")
    .select("id, username, full_name, role, is_active")
    .eq("id", userId)
    .maybeSingle();

  if (targetError) {
    log(fn, 500, "USER_LOOKUP_FAILED", req, { userId });
    return json({ error: "User lookup failed." }, 500);
  }
  if (!targetProfile) {
    log(fn, 404, "USER_NOT_FOUND", req, { userId });
    return json({ error: "User not found." }, 404);
  }

  // Block deleting the last active owner.
  if (targetProfile.role === "owner") {
    const { data: owners, error: ownersError } = await serviceClient
      .from("profiles")
      .select("id")
      .eq("role", "owner")
      .eq("is_active", true);

    if (ownersError) {
      log(fn, 500, "OWNER_COUNT_FAILED", req, { userId });
      return json({ error: "Unable to verify owner count." }, 500);
    }
    if (!owners || owners.length <= 1) {
      log(fn, 403, "LAST_OWNER", req, { userId });
      return json({ error: "Cannot delete the last owner account." }, 403);
    }
  }

  // Check for clinical/billing records linked to this staff member. Refuse to
  // delete (no cascade of clinical data) if any exist.
  const linkedChecks: Array<Promise<{ exists: boolean }>> = [
    (async () => {
      const { data, error } = await serviceClient
        .from("visits")
        .select("id")
        .or(`created_by.eq.${userId},assigned_doctor_id.eq.${userId}`)
        .limit(1);
      return { exists: !error && data && data.length > 0 };
    })(),
    (async () => {
      const { data, error } = await serviceClient
        .from("vitals")
        .select("id")
        .eq("recorded_by", userId)
        .limit(1);
      return { exists: !error && data && data.length > 0 };
    })(),
    (async () => {
      const { data, error } = await serviceClient
        .from("consultations")
        .select("id")
        .eq("doctor_id", userId)
        .limit(1);
      return { exists: !error && data && data.length > 0 };
    })(),
    (async () => {
      const { data, error } = await serviceClient
        .from("invoices")
        .select("id")
        .or(
          `created_by.eq.${userId},paid_by.eq.${userId},voided_by.eq.${userId}`,
        )
        .limit(1);
      return { exists: !error && data && data.length > 0 };
    })(),
    (async () => {
      const { data, error } = await serviceClient
        .from("prescription_items")
        .select("id")
        .filter(
          "visit_id",
          "in",
          `(SELECT id FROM visits WHERE created_by = '${userId}' OR assigned_doctor_id = '${userId}')`,
        )
        .limit(1);
      return { exists: !error && data && data.length > 0 };
    })(),
    (async () => {
      const { data, error } = await serviceClient
        .from("stock_movements")
        .select("id")
        .or(`received_by.eq.${userId},dispensed_by.eq.${userId}`)
        .limit(1);
      return { exists: !error && data && data.length > 0 };
    })(),
  ];

  const results = await Promise.all(linkedChecks);
  if (results.some((r) => r.exists)) {
    log(fn, 409, "HAS_LINKED_RECORDS", req, { userId });
    return json(
      { error: "This staff member has records. Deactivate instead." },
      409,
    );
  }

  const { error: profileDeleteError } = await serviceClient
    .from("profiles")
    .delete()
    .eq("id", userId);

  if (profileDeleteError) {
    log(fn, 500, "PROFILE_DELETE_FAILED", req, { userId });
    return json({ error: "Failed to delete staff profile." }, 500);
  }

  const { error: authDeleteError } =
    await serviceClient.auth.admin.deleteUser(userId);

  if (authDeleteError) {
    log(fn, 500, "AUTH_DELETE_FAILED", req, { userId });
    return json({ error: "Failed to delete auth account." }, 500);
  }

  log(fn, 200, "SUCCESS", req, { userId });
  return json({ success: true }, 200);
});
