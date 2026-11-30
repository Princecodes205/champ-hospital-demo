import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase';

export interface AdmissionCharge {
  accommodation_name: string;
  rule_label: string;
  billable_days: number;
  rate_naira: number;
  total_naira: number;
}

export interface AdmissionRateChange {
  id: string;
  visit_id: string;
  old_rate_naira: number;
  new_rate_naira: number;
  reason: string;
  changed_by: string;
  changed_at: string;
}

export const useAdmissionCharge = (visitId: string | null) => {
  return useQuery({
    queryKey: ['admission-charge', visitId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('admission_charge', {
        p_visit_id: visitId,
      });
      if (error) throw error;
      return (data as AdmissionCharge[]).map(row => ({
        ...row,
        billable_days: row.billable_days ?? 0,
        rate_naira: row.rate_naira ?? 0,
        total_naira: row.total_naira ?? 0,
      }))[0] ?? null as AdmissionCharge | null;
    },
    enabled: !!visitId,
  });
};

export const useOverrideAdmissionRate = (visitId: string | null) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      newRateNaira,
      reason,
    }: {
      newRateNaira: number;
      reason: string;
    }) => {
      const { data, error } = await supabase.rpc('override_admission_rate', {
        p_visit_id: visitId,
        p_new_rate_naira: newRateNaira,
        p_reason: reason,
      });
      if (error) throw error;
      return data as AdmissionRateChange;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admission-charge', visitId] });
      queryClient.invalidateQueries({ queryKey: ['visit', visitId] });
      queryClient.invalidateQueries({ queryKey: ['visits', 'queue'] });
    },
  });
};
