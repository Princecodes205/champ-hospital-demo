import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase';
import { useRealtimeResource } from '../../lib/useRealtimeResource';
import type {
  StockBatch,
  StockMovement,
  Dispensation,
  StockOverviewRow,
  PharmacyQueueItem,
  StockMovementType,
  ReceiveStockLine,
  AdjustStockInput,
} from './types';

/* ── Drug catalog (read-only active drugs) ──────────────────────────── */
export const useDrugCatalog = () => {
  return useQuery({
    queryKey: ['drugs', 'catalog'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('drugs')
        .select('*')
        .eq('is_active', true)
        .order('name', { ascending: true });
      if (error) throw error;
      return (data ?? []) as StockBatch[]; // drug fields + reorder_level
    },
    staleTime: 1000 * 60 * 5,
  });
};

/* ── Drug stock status (doctor-facing: status only, no quantities) ───── */
export const useDrugStockStatus = (drugIds: string[]) => {
  return useQuery({
    queryKey: ['drugs', 'stock-status', drugIds.join(',')],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('drug_stock_status', {
        p_drug_ids: drugIds,
      });
      if (error) throw error;
      return (data ?? []) as { drug_id: string; status: string }[];
    },
    enabled: drugIds.length > 0,
    staleTime: 1000 * 60 * 2,
  });
};

/* ── Stock overview (server-side search + filter + pagination) ──────── */
export const useStockOverview = (
  search: string | null,
  statusFilter: string | null,
  page: number,
  pageSize: number,
) => {
  return useQuery({
    queryKey: ['stock', 'overview', search, statusFilter, page, pageSize],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('stock_overview', {
        p_search: search,
        p_status_filter: statusFilter,
        p_page: page,
        p_page_size: pageSize,
      });
      if (error) throw error;
      return (data ?? []) as StockOverviewRow[];
    },
    staleTime: 1000 * 30, // short: stock changes frequently
  }) as { data: StockOverviewRow[] | undefined; isLoading: boolean; error: any };
};

/* ── Expiring / expired batches ─────────────────────────────────────── */
export const useExpiringBatches = (withinDays: number) => {
  return useQuery({
    queryKey: ['stock', 'expiring', withinDays],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('expiring_batches', {
        p_within_days: withinDays,
      });
      if (error) throw error;
      return (data ?? []) as StockBatch[];
    },
    staleTime: 1000 * 60 * 10,
  });
};

export const useExpiredBatches = () => {
  return useQuery({
    queryKey: ['stock', 'expired'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('expired_batches');
      if (error) throw error;
      return (data ?? []) as StockBatch[];
    },
    staleTime: 1000 * 60 * 10,
  });
};

/* ── Stock batches list ─────────────────────────────────────────────── */
export const useStockBatches = (drugId?: string) => {
  return useQuery({
    queryKey: ['stock', 'batches', drugId],
    queryFn: async () => {
      let query = supabase
        .from('stock_batches')
        .select('*, drugs(name, strength, form)')
        .order('expiry_date', { ascending: true });
      if (drugId) query = query.eq('drug_id', drugId);
      const { data, error } = await query;
      if (error) throw error;
      return (data ?? []) as StockBatch[];
    },
    staleTime: 1000 * 30,
  });
};

/* ── Stock movements (per drug ledger) ──────────────────────────────── */
export const useStockMovements = (drugId?: string) => {
  return useQuery({
    queryKey: ['stock', 'movements', drugId],
    queryFn: async () => {
      let query = supabase
        .from('stock_movements')
        .select('*, batches(batch_number)')
        .order('created_at', { ascending: false });
      if (drugId) query = query.eq('drug_id', drugId);
      const { data, error } = await query;
      if (error) throw error;
      return (data ?? []) as StockMovement[];
    },
    staleTime: 1000 * 30,
  });
};

/* ── Dispensations ──────────────────────────────────────────────────── */
export const useDispensations = () => {
  return useQuery({
    queryKey: ['stock', 'dispensations'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('dispensations')
        .select('*, prescription_items(visit_id, drug_id, quantity), dispensed_by:profiles(full_name)')
        .order('dispensed_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as Dispensation[];
    },
    staleTime: 1000 * 30,
  });
};

/* ── Pharmacy queue ─────────────────────────────────────────────────── */
export const usePharmacyQueue = () => {
  const { data, isLoading, error } = useQuery({
    queryKey: ['pharmacy', 'queue'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('pharmacy_queue');
      if (error) throw error;
      return (data ?? []) as PharmacyQueueItem[];
    },
    staleTime: 0, // queue changes frequently; always refetch
    refetchOnWindowFocus: true,
    refetchInterval: 30 * 1000, // 30s polling fallback for changes realtime misses
  });

  // Realtime: invalidate queue when visits, prescription_items, or dispensations change.
  // These run unconditionally (rules of hooks) before the return.
  useRealtimeResource('visits', null, [['pharmacy', 'queue']], true);
  useRealtimeResource('prescription_items', null, [['pharmacy', 'queue']], true);
  useRealtimeResource('dispensations', null, [['pharmacy', 'queue']], true);

  return { queue: data, isLoading, error };
};

/* ── Receive stock ──────────────────────────────────────────────────── */
export const useReceiveStock = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      supplier,
      deliveryDate,
      lines,
      idempotencyKey,
    }: {
      supplier: string;
      deliveryDate: string;
      lines: ReceiveStockLine[];
      idempotencyKey: string;
    }) => {
      const { data, error } = await supabase.rpc('receive_stock', {
        p_supplier: supplier,
        p_delivery_date: deliveryDate,
        p_lines: lines.map((l) => ({
          drug_id: l.drug_id,
          batch_number: l.batch_number,
          expiry_date: l.expiry_date,
          quantity: l.quantity,
          unit_cost_kobo: l.unit_cost_kobo,
        })),
        p_idempotency_key: idempotencyKey,
      });
      if (error) throw error;
      return data;
    },
    retry: 0, // idempotency key is reused on manual retry -> exactly one delivery
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['stock', 'batches'] });
      queryClient.invalidateQueries({ queryKey: ['stock', 'overview'] });
      queryClient.invalidateQueries({ queryKey: ['stock', 'expiring'] });
      queryClient.invalidateQueries({ queryKey: ['stock', 'expired'] });
      queryClient.invalidateQueries({ queryKey: ['drugs', 'catalog'] });
    },
  });
};

/* ── Dispense item ──────────────────────────────────────────────────── */
export const useDispenseItem = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (prescriptionItemId: string) => {
      const { data, error } = await supabase.rpc('dispense_item', {
        p_prescription_item_id: prescriptionItemId,
      });
      if (error) throw error;
      return data;
    },
    retry: 0,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['stock', 'batches'] });
      queryClient.invalidateQueries({ queryKey: ['stock', 'movements'] });
      queryClient.invalidateQueries({ queryKey: ['stock', 'dispensations'] });
      queryClient.invalidateQueries({ queryKey: ['stock', 'overview'] });
      queryClient.invalidateQueries({ queryKey: ['pharmacy', 'queue'] });
      queryClient.invalidateQueries({ queryKey: ['drugs', 'stock-status'] });
    },
  });
};

/* ── Adjust stock ───────────────────────────────────────────────────── */
export const useAdjustStock = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: AdjustStockInput) => {
      const { data, error } = await supabase.rpc('adjust_stock', {
        p_batch_id: input.batch_id,
        p_type: input.type as StockMovementType,
        p_quantity: input.quantity,
        p_reason: input.reason,
      });
      if (error) throw error;
      return data;
    },
    retry: 0,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['stock', 'batches'] });
      queryClient.invalidateQueries({ queryKey: ['stock', 'movements'] });
      queryClient.invalidateQueries({ queryKey: ['stock', 'overview'] });
      queryClient.invalidateQueries({ queryKey: ['stock', 'expiring'] });
      queryClient.invalidateQueries({ queryKey: ['stock', 'expired'] });
      queryClient.invalidateQueries({ queryKey: ['drugs', 'catalog'] });
    },
  });
};

/* ── Drug catalog mutations (owner) ─────────────────────────────────── */
export const useCreateDrug = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      name,
      strength,
      form,
      unitPriceNaira,
      reorderLevel,
    }: {
      name: string;
      strength: string;
      form: string;
      unitPriceNaira: number;
      reorderLevel: number;
    }) => {
      const { data, error } = await supabase.rpc('create_drug', {
        p_name: name,
        p_strength: strength,
        p_form: form,
        p_unit_price_naira: unitPriceNaira,
        p_reorder_level: reorderLevel,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['drugs', 'catalog'] });
      queryClient.invalidateQueries({ queryKey: ['stock', 'overview'] });
    },
  });
};

export const useUpdateDrug = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
      name,
      strength,
      form,
      isActive,
    }: {
      id: string;
      name: string;
      strength: string;
      form: string;
      isActive: boolean;
    }) => {
      const { data, error } = await supabase.rpc('update_drug', {
        p_id: id,
        p_name: name,
        p_strength: strength,
        p_form: form,
        p_is_active: isActive,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['drugs', 'catalog'] });
      queryClient.invalidateQueries({ queryKey: ['stock', 'overview'] });
    },
  });
};

export const useSetDrugPrice = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
      unitPriceNaira,
    }: {
      id: string;
      unitPriceNaira: number;
    }) => {
      const { data, error } = await supabase.rpc('set_drug_price', {
        p_id: id,
        p_unit_price_naira: unitPriceNaira,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['drugs', 'catalog'] });
      queryClient.invalidateQueries({ queryKey: ['stock', 'overview'] });
    },
  });
};

export const useSetReorderLevel = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
      reorderLevel,
    }: {
      id: string;
      reorderLevel: number;
    }) => {
      const { data, error } = await supabase.rpc('set_reorder_level', {
        p_id: id,
        p_reorder_level: reorderLevel,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['drugs', 'catalog'] });
      queryClient.invalidateQueries({ queryKey: ['stock', 'overview'] });
    },
  });
};
