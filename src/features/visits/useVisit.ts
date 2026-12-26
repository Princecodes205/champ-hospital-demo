import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase';
import { useRealtimeResource } from '../../lib/useRealtimeResource';
import type { Visit } from './types';
import type { PrescriptionItem } from '../drugs/types';

export const useVisit = (visitId: string) => {
  const queryClient = useQueryClient();

  const { data: visit, isLoading: visitLoading } = useQuery({
    queryKey: ['visit', visitId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('visits')
        .select('*, patients(*)')
        .eq('id', visitId)
        .single();
      if (error) throw error;
      return data as Visit & { patients: any };
    },
  });

  const { data: vitals, isLoading: vitalsLoading } = useQuery({
    queryKey: ['visit-vitals', visitId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('vitals')
        .select('*')
        .eq('visit_id', visitId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!visit,
  });

  const { data: consultation, isLoading: consultLoading } = useQuery({
    queryKey: ['visit-consultation', visitId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('consultations')
        .select('*')
        .eq('visit_id', visitId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!visit,
  });

  const { data: prescriptions, isLoading: presLoading } = useQuery({
    queryKey: ['visit-prescriptions', visitId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_prescriptions_for_visit', {
        p_visit_id: visitId,
      });
      if (error) throw error;
      return (data ?? []) as PrescriptionItem[];
    },
    enabled: !!visit,
  });

  // ── Real-time: per-row subscriptions for this visit ──
  // Each subscribes to exactly one row (id=eq.<id>), so a change only
  // invalidates the queries that care about this visit — never the whole table.
  useRealtimeResource('visits', visitId, [['visit', visitId]], true);
  useRealtimeResource('vitals', visitId, [['visit-vitals', visitId]], true);
  useRealtimeResource('consultations', visitId, [
    ['visit-consultation', visitId],
  ]);
  useRealtimeResource('prescription_items', visitId, [
    ['visit-prescriptions', visitId],
  ]);
  useRealtimeResource('visit_charges', visitId, [['visit-charges', visitId]], true, 'visit_id');

  const saveVitalsMutation = useMutation({
    mutationFn: async (vitalsData: any) => {
      // Get the current user ID directly from Supabase auth to guarantee it's not null
      const { data: { user } } = await supabase.auth.getUser();
      const userId = user?.id;

      if (!userId) {
        throw new Error("User session not found. Please log in again.");
      }

      const { recorded_by: _, ...vitals } = vitalsData;

      const cleanVitals = {
        visit_id: visitId,
        temperature_c: vitals.temperature_c === '' ? null : parseFloat(vitals.temperature_c),
        bp_systolic: vitals.bp_systolic === '' ? null : parseInt(vitals.bp_systolic),
        bp_diastolic: vitals.bp_diastolic === '' ? null : parseInt(vitals.bp_diastolic),
        pulse_bpm: vitals.pulse_bpm === '' ? null : parseInt(vitals.pulse_bpm),
        respiratory_rate: vitals.respiratory_rate === '' ? null : parseInt(vitals.respiratory_rate),
        spo2_percent: vitals.spo2_percent === '' ? null : parseInt(vitals.spo2_percent),
        weight_kg: vitals.weight_kg === '' ? null : parseFloat(vitals.weight_kg),
        height_cm: vitals.height_cm === '' ? null : parseFloat(vitals.height_cm),
        recorded_by: userId,
        recorded_at: new Date().toISOString(),
      };

      const { error: vitalsError } = await supabase
        .from('vitals')
        .upsert(cleanVitals);

      if (vitalsError) throw vitalsError;

      const { error: statusError } = await supabase
        .from('visits')
        .update({ status: 'waiting_doctor', updated_at: new Date().toISOString() })
        .eq('id', visitId);

      if (statusError) throw statusError;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['visit-vitals', visitId] });
      queryClient.invalidateQueries({ queryKey: ['visits', 'queue'] });
    },
  });

  const startConsultationMutation = useMutation({
    mutationFn: async (doctorId: string) => {
      const { error } = await supabase.rpc('begin_consultation', {
        p_visit_id: visitId,
        p_doctor_id: doctorId
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['visit', visitId] });
      queryClient.invalidateQueries({ queryKey: ['visits', 'queue'] });
    },
  });

  const completeVisitMutation = useMutation({
    mutationFn: async (consultationData: any) => {
      const { data, error, count } = await supabase.rpc('complete_visit', {
        p_visit_id: visitId,
        p_history: consultationData.history,
        p_examination: consultationData.examination,
        p_diagnosis: consultationData.diagnosis,
        p_plan: consultationData.plan,
        p_doctor_id: consultationData.doctor_id,
        // Deployed complete_visit expects p_prescriptions as a JSON string
        // (non-empty JS arrays arrive as invalid json per Postgres). Stringify
        // so jsonb_array_elements can parse it. Matches the normalization
        // documented in 0015_fix_prescription_persistence.sql.
        p_prescriptions: JSON.stringify(consultationData.prescriptions || []),
      });
      // eslint-disable-next-line no-console
      console.log('complete_visit response:', { data, error, count });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['visit', visitId] });
      queryClient.invalidateQueries({ queryKey: ['visits', 'queue'] });
      queryClient.invalidateQueries({ queryKey: ['visit-consultation', visitId] });
      queryClient.invalidateQueries({ queryKey: ['visit-prescriptions', visitId] });
      // The visit completion created an invoice (and admission invoice line).
      // Refetch invoice/billing/pharmacy queries so the totals/drug lines show.
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      queryClient.invalidateQueries({ queryKey: ['invoice'] });
      queryClient.invalidateQueries({ queryKey: ['billing-summary'] });
      queryClient.invalidateQueries({ queryKey: ['pharmacy', 'queue'] });
    },
  });

  const admitVisitMutation = useMutation({
    mutationFn: async ({ ward, admissionServiceId }: { ward: string; admissionServiceId: string }) => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('User session not found. Please log in again.');

      const { error } = await supabase.rpc('admit_visit', {
        p_visit_id: visitId,
        p_ward: ward,
        p_user_id: user.id,
        p_admission_service_id: admissionServiceId,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['visit', visitId] });
      queryClient.invalidateQueries({ queryKey: ['visits', 'queue'] });
    },
  });

  const dischargeVisitMutation = useMutation({
    mutationFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('User session not found. Please log in again.');

      const { error } = await supabase.rpc('discharge_visit', {
        p_visit_id: visitId,
        p_user_id: user.id,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['visit', visitId] });
      queryClient.invalidateQueries({ queryKey: ['visits', 'queue'] });
    },
  });

  const savePrescriptionsMutation = useMutation({
    mutationFn: async (items: PrescriptionItem[]) => {
      const { data, error, count } = await supabase.rpc('save_prescriptions_draft', {
        p_visit_id: visitId,
        p_prescriptions: items || [],
      });
      // eslint-disable-next-line no-console
      console.log('save_prescriptions_draft response:', { data, error, count });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['visit-prescriptions', visitId] });
    },
  });

  const cancelVisitMutation = useMutation({
    mutationFn: async (reason: string) => {
      const { error } = await supabase
        .from('visits')
        .update({
          status: 'cancelled',
          cancel_reason: reason,
          updated_at: new Date().toISOString()
        })
        .eq('id', visitId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['visit', visitId] });
      queryClient.invalidateQueries({ queryKey: ['visits', 'queue'] });
    },
  });

  return {
    visit,
    vitals,
    consultation,
    prescriptions,
    isLoading: visitLoading || vitalsLoading || consultLoading || presLoading,
    saveVitals: saveVitalsMutation.mutateAsync,
    beginConsultation: startConsultationMutation.mutateAsync,
    completeVisit: completeVisitMutation.mutateAsync,
    admitVisit: admitVisitMutation.mutateAsync,
    dischargeVisit: dischargeVisitMutation.mutateAsync,
    cancelVisit: cancelVisitMutation.mutateAsync,
    savePrescriptions: savePrescriptionsMutation.mutateAsync,
    isSaving: saveVitalsMutation.isPending || startConsultationMutation.isPending || completeVisitMutation.isPending || cancelVisitMutation.isPending || savePrescriptionsMutation.isPending || admitVisitMutation.isPending || dischargeVisitMutation.isPending,
  };

};
