import { useState, useEffect, useMemo, useCallback } from "react";
import {
  Button,
  Input,
  Table,
  Badge,
  LoadingSpinner,
  Dialog,
  useToast,
} from "../../components/ui";
import { useVisit } from "./useVisit";
import { useQueryClient } from "@tanstack/react-query";
import type { PrescriptionItem } from "../drugs/types";
import { supabase } from "../../lib/supabase";
import { formatNaira } from "../../lib/formatters";
import { useDrugStockStatus, useDrugCatalog } from "../pharmacy/usePharmacy";
import {
  useAdmissionCharge,
  useOverrideAdmissionRate,
} from "../billing/useAdmissionBilling";

export const VisitPage = ({
  visitId,
  userRole,
}: {
  visitId: string;
  userRole: string;
}) => {
  const {
    visit,
    isLoading,
    saveVitals,
    beginConsultation,
    cancelVisit,
    isSaving,
    vitals,
    consultation,
    prescriptions,
    completeVisit,
    admitVisit,
    dischargeVisit,
    savePrescriptions,
  } = useVisit(visitId);

  const queryClient = useQueryClient();
  const { addToast } = useToast();

  // Local state for forms
  const [vitalsForm, setVitalsForm] = useState({
    temperature_c: "",
    bp_systolic: "",
    bp_diastolic: "",
    pulse_bpm: "",
    respiratory_rate: "",
    spo2_percent: "",
    weight_kg: "",
    height_cm: "",
  });
  const [vitalsErrors, setVitalsErrors] = useState<Record<string, string>>({});
  const [consultForm, setConsultForm] = useState({
    history: "",
    examination: "",
    diagnosis: "",
    plan: "",
  });
  const [prescriptionsForm, setPrescriptionsForm] = useState<
    PrescriptionItem[]
  >([]);

  // Admission billing hooks (read-only for doctor/nurse; owner can override rate).
  const { data: admissionCharge } = useAdmissionCharge(visitId);
  const overrideAdmissionRate = useOverrideAdmissionRate(visitId);

  // Admit / discharge dialog state
  const [isAdmitOpen, setIsAdmitOpen] = useState(false);
  const [isDischargeOpen, setIsDischargeOpen] = useState(false);
  const [isEditRateOpen, setIsEditRateOpen] = useState(false);
  const [isDischargeSummaryOpen, setIsDischargeSummaryOpen] = useState(false);
  const [admitWard, setAdmitWard] = useState("");
  const [admitServiceId, setAdmitServiceId] = useState("");
  const [editRateNewRate, setEditRateNewRate] = useState("");
  const [editRateReason, setEditRateReason] = useState("");

  const handleAdmitVisit = async () => {
    if (!admitWard.trim()) {
      addToast("Ward is required to admit a patient.", "error");
      return;
    }
    if (!admitServiceId) {
      addToast("Select an accommodation service.", "error");
      return;
    }
    try {
      await admitVisit({ ward: admitWard.trim(), admissionServiceId: admitServiceId });
      setIsAdmitOpen(false);
      setAdmitWard("");
      setAdmitServiceId("");
      addToast("Patient admitted.", "success");
    } catch (err: any) {
      addToast(`Failed to admit: ${err.message}`, "error");
    }
  };

  const handleOverrideRate = async () => {
    const newRate = parseInt(editRateNewRate, 10);
    if (isNaN(newRate) || newRate <= 0) {
      addToast("Enter a valid daily rate.", "error");
      return;
    }
    if (!editRateReason.trim()) {
      addToast("A reason is required.", "error");
      return;
    }
    try {
      await overrideAdmissionRate.mutateAsync({
        newRateNaira: newRate,
        reason: editRateReason.trim(),
      });
      setIsEditRateOpen(false);
      setEditRateNewRate("");
      setEditRateReason("");
      addToast("Admission rate overridden.", "success");
    } catch (err: any) {
      addToast(`Failed to override rate: ${err.message}`, "error");
    }
  };

  const handleDischargeVisit = async () => {
    try {
      await dischargeVisit();
      setIsDischargeOpen(false);
      addToast("Patient discharged.", "success");
    } catch (err: any) {
      addToast(`Failed to discharge: ${err.message}`, "error");
    }
  };

  // Drug catalog for search — from the pharmacy module (active drugs).
  const { data: catalogDrugs } = useDrugCatalog();
  const catalog = useMemo(
    () =>
      (catalogDrugs ?? []).map((d: any) => ({
        id: d.id,
        name: d.name,
        strength: d.strength,
        form: d.form,
        unit_price_naira: d.unit_price_naira,
        is_active: d.is_active,
      })),
    [catalogDrugs],
  );

  // Stock status for every catalog drug (doctor-facing: status only,
  // no quantities or costs) — so search results show correct in-stock
  // / low-stock / out-of-stock badges even before a drug is prescribed.
  const catalogDrugIds = useMemo(
    () => catalog.map((d) => d.id),
    [catalog],
  );
  const { data: stockStatus } = useDrugStockStatus(catalogDrugIds);

  const [drugSearch, setDrugSearch] = useState("");

  // Search results from the live pharmacy catalog — every active drug shows,
  // with its correct stock-status badge (in stock / low / out of stock).
  const filteredDrugs = useMemo(
    () =>
      catalog.filter((d: any) =>
        d.name.toLowerCase().includes(drugSearch.toLowerCase()),
      ),
    [catalog, drugSearch],
  );

  // Add a drug to the prescription form. Out-of-stock drugs cannot be
  // prescribed by the doctor — the badge shows the status, but the add is
  // blocked regardless of whether the user clicks a search result or
  // presses "Add Selected Drug".
  const addDrug = useCallback(
    (drug: any) => {
      const status = stockStatus?.find((s: any) => s.drug_id === drug.id)?.status;
      if (status === 'out') {
        addToast(`Cannot prescribe "${drug.name}": it is out of stock.`, 'error');
        return;
      }
      setPrescriptionsForm((prev) => [
        ...prev,
        {
          drug_id: drug.id,
          dose: "",
          frequency: "",
          duration: "",
          quantity: 1,
          instructions: "",
        },
      ]);
      setDrugSearch("");
    },
    [stockStatus, addToast],
  );
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [removingChargeId, setRemovingChargeId] = useState<string | null>(null);
  const [isAddChargeOpen, setIsAddChargeOpen] = useState(false);

  // Charges (Stage 3)
  const [chargeServiceId, setChargeServiceId] = useState("");
  const [chargeQuantity, setChargeQuantity] = useState("1");
  const [chargeError, setChargeError] = useState("");
  const [addingCharge, setAddingCharge] = useState(false);
  const [allServices, setAllServices] = useState<any[]>([]);
  const [visitCharges, setVisitCharges] = useState<any[]>([]);

  // Load drug catalog for search from the pharmacy module — active drugs with available stock.
  // Load existing data into forms when visit data changes
  useEffect(() => {
    if (vitals) {
      setVitalsForm({
        temperature_c: vitals.temperature_c?.toString() || "",
        bp_systolic: vitals.bp_systolic?.toString() || "",
        bp_diastolic: vitals.bp_diastolic?.toString() || "",
        pulse_bpm: vitals.pulse_bpm?.toString() || "",
        respiratory_rate: vitals.respiratory_rate?.toString() || "",
        spo2_percent: vitals.spo2_percent?.toString() || "",
        weight_kg: vitals.weight_kg?.toString() || "",
        height_cm: vitals.height_cm?.toString() || "",
      });
    }
    if (consultation) {
      setConsultForm({
        history: consultation.history || "",
        examination: consultation.examination || "",
        diagnosis: consultation.diagnosis || "",
        plan: consultation.plan || "",
      });
    }
    // Load existing prescriptions into the form so they persist across reloads.
    // Applies to both draft (non-completed) and completed visits.
    if (
      prescriptions &&
      prescriptionsForm.length === 0
    ) {
      setPrescriptionsForm(
        prescriptions.map((p) => ({
          drug_id: p.drug_id,
          dose: p.dose || "",
          frequency: p.frequency || "",
          duration: p.duration || "",
          quantity: p.quantity || 1,
          instructions: p.instructions || "",
        })),
      );
    }

    // Load services and existing charges for this visit
    if (visit) {
      (async () => {
        const { data } = await supabase
          .from("services")
          .select("*")
          .eq("is_active", true)
          .order("name", { ascending: true });
        if (data) setAllServices(data as any[]);

        const { data: admissionServices } = await supabase
          .from("services")
          .select("*")
          .eq("is_active", true)
          .eq("is_admission_fee", true)
          .order("name", { ascending: true });
        const admissionList = admissionServices ?? [];
        setAllServices((prev: any[]) => [
          ...prev.filter((s: any) => !s.is_admission_fee),
          ...admissionList,
        ]);

        const { data: charges } = await supabase
          .from("visit_charges")
          .select("*, services(name)")
          .eq("visit_id", visitId)
          .order("created_at", { ascending: true });
        if (charges) {
          setVisitCharges(
            charges.map((c: any) => ({
              ...c,
              service_name: c.services?.name || c.service_name || "Unknown Service",
            }))
          );
        }
      })();
    }
  }, [vitals, consultation, prescriptions, visit, visitId, prescriptionsForm.length]);

  const handleAddCharge = async (e: React.FormEvent) => {
    e.preventDefault();
    setChargeError("");
    setAddingCharge(true);
    const serviceId = chargeServiceId;
    const quantity = parseInt(chargeQuantity, 10);
    if (!serviceId) {
      setChargeError("Select a service.");
      addToast("Select a service.", "error");
      setAddingCharge(false);
      return;
    }
    if (isNaN(quantity) || quantity <= 0) {
      setChargeError("Enter a valid quantity.");
      addToast("Enter a valid quantity.", "error");
      setAddingCharge(false);
      return;
    }
    try {
      const { data: newCharge, error: rpcError } = await supabase.rpc("add_visit_charge", {
        p_visit_id: visitId,
        p_service_id: serviceId,
        p_quantity: quantity,
      });

      if (rpcError) {
        setChargeError(rpcError.message || "Failed to add charge.");
        addToast(rpcError.message || "Failed to add charge.", "error");
        setAddingCharge(false);
        return;
      }

      setChargeServiceId("");
      setChargeQuantity("1");

      // Optimistically add to local state so it appears immediately
      const service = allServices.find((s: any) => s.id === serviceId);
      const unitPrice = service?.unit_price_naira || 0;
      const optimisticCharge = {
        id: newCharge?.id || `temp-${Date.now()}`,
        visit_id: visitId,
        service_id: serviceId,
        service_name: service?.name || "Unknown Service",
        quantity: quantity,
        unit_price_naira: unitPrice,
        line_total_naira: unitPrice * quantity,
        added_by: (window as any).userId,
        created_at: new Date().toISOString(),
      };
      setVisitCharges((prev: any[]) => [...prev, optimisticCharge]);

      // Refetch to sync with the server
      const { data: charges, error: refetchError } = await supabase
        .from("visit_charges")
        .select("*, services(name)")
        .eq("visit_id", visitId)
        .order("created_at", { ascending: true });

      if (refetchError) {
        addToast("Charge added, but failed to refresh the list. Please reload.", "error");
        setAddingCharge(false);
        return;
      }

      if (charges) {
        setVisitCharges(
          charges.map((c: any) => ({
            ...c,
            service_name: c.services?.name || c.service_name || "Unknown Service",
          }))
        );
      }
      addToast("Charge added successfully.", "success");
    } catch (err: any) {
      setChargeError(err.message || "Failed to add charge.");
      addToast(err.message || "Failed to add charge.", "error");
    } finally {
      setAddingCharge(false);
    }
  };

  const handleRemoveCharge = async (id: string) => {
    // Save previous state in case we need to revert
    const previousCharges = visitCharges;

    setRemovingChargeId(id);

    // Optimistically remove immediately
    setVisitCharges((prev: any[]) => prev.filter((c) => c.id !== id));

    try {
      const { error: deleteError } = await supabase
        .from("visit_charges")
        .delete()
        .eq("id", id);

      if (deleteError) {
        // Revert optimistic removal on server error
        setVisitCharges(previousCharges);
        addToast(deleteError.message || "Failed to remove charge from server.", "error");
        setRemovingChargeId(null);
        return;
      }

      addToast("Charge removed.", "success");

      // Refetch to sync with server
      const { data: charges, error: refetchError } = await supabase
        .from("visit_charges")
        .select("*, services(name)")
        .eq("visit_id", visitId)
        .order("created_at", { ascending: true });

      if (refetchError) {
        addToast("Charge removed, but failed to sync with server. Please reload.", "error");
        setRemovingChargeId(null);
        return;
      }

      if (charges) {
        setVisitCharges(
          charges.map((c: any) => ({
            ...c,
            service_name: c.services?.name || c.service_name || "Unknown Service",
          }))
        );
      }
    } catch (err: any) {
      // Revert optimistic removal on exception
      setVisitCharges(previousCharges);
      addToast(err.message || "Failed to remove charge.", "error");
    } finally {
      setRemovingChargeId(null);
    }
  };

  const handleCompleteVisit = async () => {
    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      const userId = user?.id;

      if (!userId || authError) {
        throw new Error("User session not found. Please log in again.");
      }

      // 1. Insert or update the consultation
      const { data: consultData, error: consultError, count: consultCount } =
        await supabase
          .from("consultations")
          .upsert({
            visit_id: visitId,
            history: consultForm.history || "",
            examination: consultForm.examination || "",
            diagnosis: consultForm.diagnosis || "",
            plan: consultForm.plan || "",
            doctor_id: userId,
            updated_at: new Date().toISOString(),
          })
          .select();
      // eslint-disable-next-line no-console
      console.log("Upsert consultations response:", { data: consultData, error: consultError, count: consultCount });
      if (consultError) throw consultError;

      // Invoice + invoice items + prescriptions are all created server-side inside
      // complete_visit. Do NOT create them here — that caused duplicates and a
      // mismatch between prescriptions, the pharmacy queue, and the invoice.
      // Just record the consultation, then let complete_visit handle the rest.

      // Guard: warn if no prescriptions were added (they won't be saved).
      if (prescriptionsForm.length === 0) {
        addToast("No prescriptions were added. Visit will complete without any drugs.", "info");
      }

      // Debug: log what's being sent to the RPC.
      // eslint-disable-next-line no-console
      console.log("Complete visit — prescriptions being sent:", prescriptionsForm);

      // 7. Mark the visit as completed via RPC (creates invoice, invoice items,
      // and prescription items server-side, idempotently).
      await completeVisit({
        history: consultForm.history || "",
        examination: consultForm.examination || "",
        diagnosis: consultForm.diagnosis || "",
        plan: consultForm.plan || "",
        doctor_id: userId,
        prescriptions: prescriptionsForm,
      });

      // Refresh all visit data so the completed status shows without reloading
      await queryClient.invalidateQueries({ queryKey: ['visit', visitId] });
      await queryClient.invalidateQueries({ queryKey: ['visit-consultation', visitId] });
      await queryClient.invalidateQueries({ queryKey: ['visit-prescriptions', visitId] });
      // Belt and braces: invoice/billing queries are also invalidated in
      // useVisit.ts onSuccess, but re-invalidate here so the invoice page
      // reflects new drug lines/total immediately.
      await queryClient.invalidateQueries({ queryKey: ['invoices'] });
      await queryClient.invalidateQueries({ queryKey: ['invoice'] });
      await queryClient.invalidateQueries({ queryKey: ['billing-summary'] });

      addToast("Visit completed successfully!", "success");
    } catch (err: any) {
      console.error(err.message);
      addToast(`Error completing visit: ${err.message}`, "error");
    }
  };

  const calculateBMI = () => {
    const w = parseFloat(vitalsForm.weight_kg);
    const h = parseFloat(vitalsForm.height_cm) / 100;
    if (!w || !h) return null;
    return (w / (h * h)).toFixed(1);
  };

  const handleSaveVitals = async () => {
    setVitalsErrors({});
    const errors: Record<string, string> = {};
    let hasError = false;

    const rules: Record<string, { min: number; max: number; example: string }> =
      {
        temperature_c: { min: 30, max: 45, example: "36.5" },
        bp_systolic: { min: 40, max: 300, example: "120" },
        bp_diastolic: { min: 30, max: 200, example: "80" },
        pulse_bpm: { min: 30, max: 250, example: "72" },
        respiratory_rate: { min: 5, max: 60, example: "16" },
        spo2_percent: { min: 50, max: 100, example: "98" },
        weight_kg: { min: 0.1, max: 600, example: "70" },
        height_cm: { min: 10, max: 300, example: "170" },
      };

    Object.entries(rules).forEach(([field, rule]) => {
      const value = vitalsForm[field as keyof typeof vitalsForm];
      if (value !== "") {
        const num = parseFloat(value);
        if (isNaN(num) || num < rule.min || num > rule.max) {
          errors[field] =
            `Enter a real value between ${rule.min} and ${rule.max} (e.g. ${rule.example})`;
          hasError = true;
        }
      }
    });

    if (hasError) {
      setVitalsErrors(errors);
      return;
    }

    try {
      await saveVitals({
        ...vitalsForm,
        recorded_by: (window as any).userId,
      });
    } catch (err: any) {
      console.error(err.message);
    }
  };

  const handleSaveConsultation = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      const userId = user?.id;

      if (!userId) {
        throw new Error("User session not found. Please log in again.");
      }

      const payload = {
        history: consultForm.history || "",
        examination: consultForm.examination || "",
        diagnosis: consultForm.diagnosis || "",
        plan: consultForm.plan || "",
        doctor_id: userId,
      };

      const { error } = await supabase.from("consultations").upsert({
        visit_id: visitId,
        ...payload,
        updated_at: new Date().toISOString(),
      });

      if (error) throw error;
      addToast("Consultation saved successfully!", "success");
    } catch (err: any) {
      console.error(err.message);
      addToast(`Error saving consultation: ${err.message}`, "error");
    }
  };

  const handleCancelVisit = async () => {
    if (!cancelReason.trim()) {
      setCancelReason("Reason is required");
      return;
    }

    try {
      await cancelVisit(cancelReason);
      setCancelDialogOpen(false);
      setCancelReason("");
    } catch (err: any) {
      console.error("Cancellation failed:", err);
    }
  };

  if (isLoading)
    return (
      <div className="p-8 space-y-6">
        <LoadingSpinner />
      </div>
    );
  if (!visit) return <div className="p-8 text-center">Visit not found.</div>;
  const cancelReasonText = (
    visit as typeof visit & { cancel_reason?: string | null }
  ).cancel_reason;

  return (
    <div className="space-y-8 max-w-5xl mx-auto">
      <div className="flex items-center justify-between border-b pb-4">
        <div className="flex flex-col">
          <h1 className="text-2xl font-bold">Clinical Visit</h1>
          <p className="text-sm text-muted-foreground">
            Patient: {visit.patients?.full_name} (
            {visit.patients?.patient_number})
          </p>
          {visit.created_at && (
            <p className="text-xs text-muted-foreground mt-1">
              Created: {new Date(visit.created_at).toLocaleString()}
            </p>
          )}
        </div>
        <div className="flex gap-3">
          <Badge
            variant={
              visit.status === "completed"
                ? "success"
                : visit.status === "cancelled"
                  ? "error"
                  : "neutral"
            }
            style={
              visit.status === "in_consultation"
                ? { backgroundColor: "#5500FF", color: "#FFFFFF" }
                : visit.status === "waiting_triage" ||
                  visit.status === "waiting_doctor"
                  ? { backgroundColor: "#fef3c7", color: "#854d0e" }
                  : undefined
            }
          >
            {visit.status.replace("_", " ")}
          </Badge>
          {visit.status !== "completed" && visit.status !== "cancelled" && (
            <Button
              variant="danger"
              onClick={() => setCancelDialogOpen(true)}
              className="h-7 px-2 text-xs"
            >
              Cancel Visit
            </Button>
          )}
        </div>
      </div>
      {visit.status === "cancelled" && cancelReasonText && (
        <div className="p-4 border border-destructive/30 bg-destructive/5 rounded-card">
          <div className="flex items-start gap-2">
            <span className="text-destructive font-bold text-xs uppercase tracking-wider">
              Reason:
            </span>
            <p className="text-sm text-foreground/80">{cancelReasonText}</p>
          </div>
        </div>
      )}
      <Dialog
        isOpen={cancelDialogOpen}
        onClose={() => setCancelDialogOpen(false)}
        title="Cancel Visit"
      >
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Please provide a reason for cancelling this visit. This action
            cannot be undone.
          </p>
          <Input
            label="Reason for Cancellation"
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            placeholder="e.g., Patient no-show, duplicate record..."
          />
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="ghost" onClick={() => setCancelDialogOpen(false)}>
              Keep Visit
            </Button>
            <Button
              variant="danger"
              onClick={handleCancelVisit}
              isLoading={isSaving}
            >
              Confirm Cancellation
            </Button>
          </div>
        </div>
      </Dialog>

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Vitals</h2>
          {visit.status !== "completed" && visit.status !== "cancelled" && (
            <Button onClick={handleSaveVitals} isLoading={isSaving}>
              Save Vitals & Send to Doctor
            </Button>
          )}
        </div>
        <div
          className={`p-4 border rounded-card bg-card grid grid-cols-2 md:grid-cols-4 gap-4 ${visit.status === "completed" || visit.status === "cancelled" ? "opacity-70 pointer-events-none" : ""}`}
        >
          <Input
            label="Temp (°C)"
            type="number"
            value={vitalsForm.temperature_c}
            error={vitalsErrors.temperature_c}
            onChange={(e) =>
              setVitalsForm({ ...vitalsForm, temperature_c: e.target.value })
            }
          />
          <Input
            label="BP Systolic"
            type="number"
            value={vitalsForm.bp_systolic}
            error={vitalsErrors.bp_systolic}
            onChange={(e) =>
              setVitalsForm({ ...vitalsForm, bp_systolic: e.target.value })
            }
          />
          <Input
            label="BP Diastolic"
            type="number"
            value={vitalsForm.bp_diastolic}
            error={vitalsErrors.bp_diastolic}
            onChange={(e) =>
              setVitalsForm({ ...vitalsForm, bp_diastolic: e.target.value })
            }
          />
          <Input
            label="Pulse (bpm)"
            type="number"
            value={vitalsForm.pulse_bpm}
            error={vitalsErrors.pulse_bpm}
            onChange={(e) =>
              setVitalsForm({ ...vitalsForm, pulse_bpm: e.target.value })
            }
          />
          <Input
            label="SpO2 (%)"
            type="number"
            value={vitalsForm.spo2_percent}
            error={vitalsErrors.spo2_percent}
            onChange={(e) =>
              setVitalsForm({ ...vitalsForm, spo2_percent: e.target.value })
            }
          />
          <Input
            label="Resp. Rate"
            type="number"
            value={vitalsForm.respiratory_rate}
            error={vitalsErrors.respiratory_rate}
            onChange={(e) =>
              setVitalsForm({ ...vitalsForm, respiratory_rate: e.target.value })
            }
          />
          <Input
            label="Weight (kg)"
            type="number"
            value={vitalsForm.weight_kg}
            error={vitalsErrors.weight_kg}
            onChange={(e) =>
              setVitalsForm({ ...vitalsForm, weight_kg: e.target.value })
            }
          />
          <Input
            label="Height (cm)"
            type="number"
            value={vitalsForm.height_cm}
            error={vitalsErrors.height_cm}
            onChange={(e) =>
              setVitalsForm({ ...vitalsForm, height_cm: e.target.value })
            }
          />
          <div className="col-span-full p-3 bg-muted rounded-control flex justify-between items-center">
            <span className="text-sm font-medium">Computed BMI:</span>
            <span className="text-lg font-bold text-primary">
              {calculateBMI() || "--"} kg/m²
            </span>
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Consultation</h2>
          {(userRole === "doctor" || userRole === "owner") &&
            visit.status !== "completed" &&
            visit.status !== "cancelled" && (
              <div className="flex gap-2">
                {consultation || visit.status === "in_consultation" ? (
                  <Button onClick={handleSaveConsultation} isLoading={isSaving}>
                    Save Draft
                  </Button>
                ) : (
                  <Button
                    onClick={() => beginConsultation((window as any).userId)}
                    isLoading={isSaving}
                  >
                    Start Consultation
                  </Button>
                )}
              </div>
            )}
        </div>
        <div
          className={`p-4 border rounded-card bg-card space-y-4 ${userRole === "nurse" || visit.status === "completed" || visit.status === "cancelled" ? "opacity-70 pointer-events-none" : ""}`}
        >
          <div className="grid grid-cols-1 gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium">History</label>
              <textarea
                className="p-2 rounded-control border bg-background text-foreground h-24 focus:ring-2 focus:ring-primary/50 outline-none"
                value={consultForm.history}
                onChange={(e) =>
                  setConsultForm({ ...consultForm, history: e.target.value })
                }
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium">Examination</label>
              <textarea
                className="p-2 rounded-control border bg-background text-foreground h-24 focus:ring-2 focus:ring-primary/50 outline-none"
                value={consultForm.examination}
                onChange={(e) =>
                  setConsultForm({
                    ...consultForm,
                    examination: e.target.value,
                  })
                }
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium">Diagnosis</label>
              <textarea
                className="p-2 rounded-control border bg-background text-foreground h-24 focus:ring-2 focus:ring-primary/50 outline-none"
                value={consultForm.diagnosis}
                onChange={(e) =>
                  setConsultForm({ ...consultForm, diagnosis: e.target.value })
                }
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium">Plan</label>
              <textarea
                className="p-2 rounded-control border bg-background text-foreground h-24 focus:ring-2 focus:ring-primary/50 outline-none"
                value={consultForm.plan}
                onChange={(e) =>
                  setConsultForm({ ...consultForm, plan: e.target.value })
                }
              />
            </div>
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Prescriptions</h2>
        </div>
        <div
          className={`p-4 border rounded-card bg-card space-y-4 ${visit.status === "completed" || visit.status === "cancelled" ? "opacity-70 pointer-events-none" : ""}`}
        >
          <div className="space-y-2">
            <div className="relative w-full max-w-md">
              <Input
                placeholder="Search drug catalog..."
                className="w-full"
                value={drugSearch}
                onChange={(e) => {
                  setDrugSearch(e.target.value);
                }}
              />
              {drugSearch.trim() !== "" && filteredDrugs.length > 0 && (
                <div className="absolute z-20 w-full bg-background border border-input rounded-control shadow-lg mt-1 max-h-48 overflow-y-auto">
                  {filteredDrugs.slice(0, 8).map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => {
                        addDrug(d);
                      }}
                      className="w-full text-left px-3 py-2 text-sm hover:bg-muted hover:text-primary transition-colors border-b last:border-0"
                    >
                      <div className="font-medium">{d.name}</div>
                      <div className="text-xs text-muted-foreground">
                        {d.strength} · {d.form}
                      </div>
                      <div className="text-xs">
                        <Badge
                          variant={
                            stockStatus?.find((s: any) => s.drug_id === d.id)?.status === 'out'
                              ? 'error'
                              : stockStatus?.find((s: any) => s.drug_id === d.id)?.status === 'low'
                              ? 'warning'
                              : 'success'
                          }
                          className="leading-none"
                        >
                          {stockStatus?.find((s: any) => s.drug_id === d.id)?.status === 'out'
                            ? 'Out of stock'
                            : stockStatus?.find((s: any) => s.drug_id === d.id)?.status === 'low'
                            ? 'Low stock'
                            : 'In stock'}
                        </Badge>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <Button
              onClick={() => {
                const drug =
                  filteredDrugs.find(
                    (d) => d.name.toLowerCase() === drugSearch.toLowerCase(),
                  ) || filteredDrugs[0];
                if (!drug) return;
                addDrug(drug);
              }}
              className="w-full md:w-auto"
              disabled={filteredDrugs.length === 0 || drugSearch.trim() === ""}
            >
              Add Selected Drug
            </Button>
          </div>

          <div className="space-y-3">
            {prescriptionsForm.length === 0 ? (
              <div className="text-sm text-muted-foreground text-center py-4">
                No drugs prescribed yet. Search and add one above.
              </div>
            ) : (
              <div className="space-y-2">
                {prescriptionsForm.map((item, idx) => {
                  const drug = catalog.find((d) => d.id === item.drug_id);
                  return (
                    <div
                      key={idx}
                      className="p-3 border rounded-control bg-background flex flex-col md:flex-row md:items-center gap-3"
                    >
                      <div className="w-full md:w-48 flex flex-col gap-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-foreground">
                            {drug?.name || "Unknown"}
                          </span>
                          <Badge
                            variant={
                              stockStatus?.find((s: any) => s.drug_id === item.drug_id)?.status === 'out'
                                ? 'error'
                                : stockStatus?.find((s: any) => s.drug_id === item.drug_id)?.status === 'low'
                                ? 'warning'
                                : 'success'
                            }
                            className="leading-none"
                          >
                            {stockStatus?.find((s: any) => s.drug_id === item.drug_id)?.status === 'out'
                              ? 'Out of stock'
                              : stockStatus?.find((s: any) => s.drug_id === item.drug_id)?.status === 'low'
                              ? 'Low stock'
                              : 'In stock'}
                          </Badge>
                        </div>
                        <span className="text-xs text-muted-foreground">
                          {drug?.strength || ""} · {drug?.form || ""}
                        </span>
                        {drug && drug.unit_price_naira === 0 && (
                          <span className="text-xs font-medium text-destructive">
                            No price set
                          </span>
                        )}
                      </div>
                      <div className="flex flex-col md:flex-row md:gap-3 gap-2 w-full md:w-auto min-w-[120px]">
                        <Input
                          label="Dose"
                          className="w-full"
                          value={item.dose}
                          onChange={(e) =>
                            setPrescriptionsForm(
                              prescriptionsForm.map((p, i) =>
                                i === idx ? { ...p, dose: e.target.value } : p,
                              ),
                            )
                          }
                        />
                        <Input
                          label="Frequency"
                          className="w-full"
                          value={item.frequency}
                          onChange={(e) =>
                            setPrescriptionsForm(
                              prescriptionsForm.map((p, i) =>
                                i === idx
                                  ? { ...p, frequency: e.target.value }
                                  : p,
                              ),
                            )
                          }
                        />
                        <Input
                          label="Duration"
                          className="w-full"
                          value={item.duration}
                          onChange={(e) =>
                            setPrescriptionsForm(
                              prescriptionsForm.map((p, i) =>
                                i === idx
                                  ? { ...p, duration: e.target.value }
                                  : p,
                              ),
                            )
                          }
                        />
                        <Input
                          label="Qty"
                          type="number"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          min="1"
                          className="w-full"
                          value={String(item.quantity)}
                          onChange={(e) =>
                            setPrescriptionsForm(
                              prescriptionsForm.map((p, i) =>
                                i === idx
                                  ? {
                                      ...p,
                                      quantity:
                                        parseInt(e.target.value.replace(/\D/g, "")) || 1,
                                    }
                                  : p,
                              ),
                            )
                          }
                          onPaste={(e) => {
                            e.preventDefault();
                            const text = e.clipboardData?.getData("text") || "";
                            const digits = text.replace(/\D/g, "");
                            if (!digits) return;
                            setPrescriptionsForm(
                              prescriptionsForm.map((p, i) =>
                                i === idx ? { ...p, quantity: parseInt(digits) || 1 } : p
                              )
                            );
                          }}
                        />
                        <div className="md:flex-none flex items-end">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-destructive"
                            onClick={() =>
                              setPrescriptionsForm(
                                prescriptionsForm.filter((_, i) => i !== idx),
                              )
                            }
                          >
                            Remove
                          </Button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Save Prescriptions Draft — saves prescriptions without completing the visit */}
          {visit.status !== "completed" && visit.status !== "cancelled" && (
            <div className="flex justify-end">
              <Button
                onClick={async () => {
                  // eslint-disable-next-line no-console
                  console.log("Save draft — prescriptionsForm:", prescriptionsForm);
                  if (prescriptionsForm.length === 0) {
                    addToast("No prescriptions to save.", "info");
                    return;
                  }
                  try {
                    await savePrescriptions(prescriptionsForm);
                    addToast("Prescriptions saved.", "success");
                    // Refresh the prescriptions list so the UI shows what's in the DB.
                    await queryClient.invalidateQueries({ queryKey: ['visit-prescriptions', visitId] });
                  } catch (err: any) {
                    console.error("Save draft failed:", err);
                    addToast(`Failed to save prescriptions: ${err.message}`, "error");
                  }
                }}
                isLoading={isSaving}
                disabled={prescriptionsForm.length === 0 || isSaving}
                variant="primary"
                size="sm"
              >
                Save Prescriptions Draft
              </Button>
            </div>
          )}
        </div>
      </section>

      {/* Charges (Stage 3) — add billable services before the visit is completed. */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Charges</h2>
          {visit.status !== "completed" && visit.status !== "cancelled" && (
            <Button onClick={() => setIsAddChargeOpen(true)}>Add Charge</Button>
          )}
        </div>
        <div
          className={`p-4 border rounded-card bg-card space-y-4 ${visit.status === "completed" || visit.status === "cancelled" ? "opacity-70 pointer-events-none" : ""}`}
        >
          {chargeError && (
            <div className="text-sm text-destructive">{chargeError}</div>
          )}
          {visitCharges.length === 0 ? (
            <div className="text-sm text-muted-foreground">No charges added yet.</div>
          ) : (
            <Table
              columns={[
                { header: "Service", accessor: "service_name" },
                { header: "Qty", accessor: "quantity" },
                { header: "Unit Price", accessor: "unit_price_naira" },
                { header: "Total", accessor: "line_total_naira" },
                { header: "Action", accessor: "action" },
              ]}
              data={visitCharges.map((c: any) => ({
                ...c,
                unit_price_naira: formatNaira(c.unit_price_naira),
                line_total_naira: formatNaira(
                  (c.quantity as number) * (c.unit_price_naira as number),
                ),
                action: (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleRemoveCharge(c.id as string)}
                    isLoading={removingChargeId === c.id}
                    disabled={removingChargeId === c.id}
                  >
                    Remove
                  </Button>
                ),
              }))}
            />
          )}
        </div>
      </section>

      {/* Pinned running admission cost — visible while admitted (doctor/nurse/owner). */}
      {visit.status === "admitted" && admissionCharge && (
        <section className="border border-primary rounded-xl bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-primary">
              Running admission cost
            </h3>
            <Badge variant="neutral">
              Admitted — {admissionCharge.rule_label}
            </Badge>
          </div>
          <div className="space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Accommodation</span>
              <span className="font-medium">{admissionCharge.accommodation_name}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">
                Billable days
              </span>
              <span className="font-medium">{admissionCharge.billable_days}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Daily rate</span>
              <span className="font-medium">{formatNaira(admissionCharge.rate_naira)}</span>
            </div>
            <div className="flex justify-between text-lg font-bold border-t pt-3">
              <span>Total so far</span>
              <span className="text-right">{formatNaira(admissionCharge.total_naira)}</span>
            </div>
          </div>
          {(userRole === "owner") && (
            <div className="mt-3 flex justify-end gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setEditRateNewRate(admissionCharge.rate_naira.toString());
                  setIsEditRateOpen(true);
                }}
                disabled={overrideAdmissionRate.isPending}
              >
                Edit rate
              </Button>
            </div>
          )}
        </section>
      )}
      {visit.status === "admitted" && !admissionCharge && !isSaving && (
        <div className="text-sm text-muted-foreground">
          Admission billing details not available for this visit.
        </div>
      )}

      {/* Admit / Discharge — doctor/owner only, after a visit is completed */}
      {(userRole === "doctor" || userRole === "owner") && visit && (
        <>
          {visit.status === "completed" && (
            <div className="flex justify-end pt-6">
              <Button
                onClick={() => setIsAdmitOpen(true)}
                isLoading={isSaving}
                className="w-full md:w-auto"
              >
                Admit Patient
              </Button>
            </div>
          )}
          {visit.status === "admitted" && (
            <div className="flex justify-end pt-6 gap-2">
              <Button
                variant="secondary"
                onClick={() => setIsDischargeSummaryOpen(true)}
                className="w-full md:w-auto"
              >
                Discharge Summary
              </Button>
              <Button
                onClick={() => setIsDischargeOpen(true)}
                isLoading={isSaving}
                className="w-full md:w-auto"
              >
                Discharge Patient
              </Button>
            </div>
          )}
          <p className="text-xs text-muted-foreground pt-2">
            {visit.status === "admitted" && (
              <>
                Admitted <b>{new Date(visit.admitted_at ?? "").toLocaleString("en-NG", { timeZone: "Africa/Lagos", hour: "numeric", minute: "2-digit", hour12: true })}</b>
                {visit.ward && ` — Ward ${visit.ward}`}
              </>
            )}
            {visit.status === "completed" && visit.discharged_at && (
              <>
                Discharged <b>{new Date(visit.discharged_at ?? "").toLocaleString("en-NG", { timeZone: "Africa/Lagos", hour: "numeric", minute: "2-digit", hour12: true })}</b>
              </>
            )}
          </p>
        </>
      )}

      {/* Complete Visit — final action at the very bottom of the page */}
      {visit.status !== "completed" && visit.status !== "cancelled" && (
        <div className="flex justify-end pt-6">
          <Button
            onClick={handleCompleteVisit}
            isLoading={isSaving}
            className="w-full md:w-auto"
          >
            Complete Visit
          </Button>
        </div>
      )}

      {/* Admit Dialog */}
      <Dialog isOpen={isAdmitOpen} onClose={() => setIsAdmitOpen(false)} title="Admit Patient">
        <form onSubmit={(e) => { e.preventDefault(); handleAdmitVisit(); }} className="space-y-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-foreground/80">Accommodation</label>
            <select
              className="px-3 py-2 rounded-control border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
              value={admitServiceId}
              onChange={(e) => setAdmitServiceId(e.target.value)}
              required
            >
              <option value="">Select accommodation</option>
              {allServices
                .filter((s: any) => s.is_admission_fee)
                .map((s: any) => (
                  <option key={s.id} value={s.id as string}>
                    {s.name} — {formatNaira(s.unit_price_naira)} / day
                  </option>
                ))}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-foreground/80">Ward</label>
            <Input
              required
              value={admitWard}
              onChange={(e) => setAdmitWard(e.target.value)}
              placeholder="e.g. Ward A"
            />
          </div>
          <p className="text-xs text-muted-foreground">
            Admission is recorded in Africa/Lagos time (12-hour format). The
            daily rate is frozen from the accommodation service's current price.
          </p>
          <Button type="submit" className="w-full" isLoading={isSaving}>
            Admit Patient
          </Button>
        </form>
      </Dialog>

      {/* Discharge Dialog */}
      <Dialog isOpen={isDischargeOpen} onClose={() => setIsDischargeOpen(false)} title="Discharge Patient">
        <form onSubmit={(e) => { e.preventDefault(); handleDischargeVisit(); }} className="space-y-4">
          <p className="text-sm">
            Discharge this patient and return the visit to completed status.
          </p>
          <Button type="submit" className="w-full" isLoading={isSaving}>
            Confirm Discharge
          </Button>
        </form>
      </Dialog>

      {/* Owner: Edit admission rate dialog */}
      <Dialog
        isOpen={isEditRateOpen}
        onClose={() => setIsEditRateOpen(false)}
        title="Edit Admission Rate"
      >
        <form onSubmit={(e) => { e.preventDefault(); handleOverrideRate(); }} className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Change the daily admission rate for this visit. Owner only — allowed
            while the visit is admitted. A reason is required and the change is
            recorded in the audit trail.
          </p>
          <Input
            label="New daily rate (₦)"
            type="number"
            value={editRateNewRate}
            onChange={(e) => setEditRateNewRate(e.target.value)}
            required
          />
          <Input
            label="Reason (required)"
            placeholder="e.g. Family requested upgrade to private room"
            value={editRateReason}
            onChange={(e) => setEditRateReason(e.target.value)}
            required
          />
          <Button variant="danger" type="submit" className="w-full" isLoading={overrideAdmissionRate.isPending}>
            Confirm Rate Change
          </Button>
        </form>
      </Dialog>

      {/* Discharge summary dialog */}
      <Dialog
        isOpen={isDischargeSummaryOpen}
        onClose={() => setIsDischargeSummaryOpen(false)}
        title="Discharge Summary"
      >
        {admissionCharge && (
          <>
            <p className="text-sm text-muted-foreground">
              Review the admission billing before discharging. One admission
              invoice line (source "admission") will be added to this visit's
              invoice at discharge.
            </p>
            <div className="space-y-2 p-3 bg-muted rounded-control">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Accommodation</span>
                <span className="font-medium">{admissionCharge.accommodation_name}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Counting rule</span>
                <span className="font-medium">{admissionCharge.rule_label}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Billable days</span>
                <span className="font-medium">{admissionCharge.billable_days}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Daily rate</span>
                <span className="font-medium">{formatNaira(admissionCharge.rate_naira)}</span>
              </div>
              <div className="flex justify-between text-lg font-bold border-t pt-3">
                <span>Admission total</span>
                <span className="text-right">{formatNaira(admissionCharge.total_naira)}</span>
              </div>
            </div>
          </>
        )}
      </Dialog>

      {/* Add Charge Dialog */}
      <Dialog
        isOpen={isAddChargeOpen}
        onClose={() => setIsAddChargeOpen(false)}
        title="Add Charge"
      >
        <form onSubmit={handleAddCharge} className="space-y-4">
          <div className="flex flex-col gap-1.5 w-full">
            <label className="text-sm font-medium text-foreground/80">Service</label>
            <select
              className="px-3 py-2 rounded-control border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
              value={chargeServiceId}
              onChange={(e) => setChargeServiceId(e.target.value)}
              required
            >
              <option value="">Select a service</option>
              {allServices
                .filter((s: any) => !s.is_admission_fee)
                .map((s: any) => (
                  <option key={s.id} value={s.id as string}>
                    {s.name} — {formatNaira(s.unit_price_naira)}
                  </option>
                ))}
            </select>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input
              label="Quantity"
              type="number"
              value={chargeQuantity}
              onChange={(e) => setChargeQuantity(e.target.value)}
              required
            />
          </div>
          <p className="text-xs text-muted-foreground">
            The charge is snapshot at the service's current price and added to
            the invoice when the visit is completed.
          </p>
          <Button type="submit" className="w-full" isLoading={addingCharge}>
            Add Charge
          </Button>
        </form>
      </Dialog>
    </div>
  );
};
