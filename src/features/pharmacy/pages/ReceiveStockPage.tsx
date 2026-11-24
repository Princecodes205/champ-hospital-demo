import React, { useState } from 'react';
import {
  Table,
  Button,
  Input,
  EmptyState,
  LoadingSpinner,
  useToast,
} from '../../../components/ui';
import { supabase } from '../../../lib/supabase';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useReceiveStock } from '../usePharmacy';
import type { ReceiveStockLine } from '../types';
import { z } from 'zod';

/** Stage 4 Task 13 — Receive stock screen.
 * Supplier, delivery date, drug typeahead rows, batch number, expiry, quantity, unit cost.
 * One submit, one idempotency key; Retry on failure (retry: 0 keeps exactly-once semantics).
 */
const lineSchema = z.object({
  drug_id: z.string().min(1, 'Select a drug'),
  batch_number: z.string().min(1, 'Batch number is required'),
  expiry_date: z.string().min(1, 'Expiry date is required'),
  quantity: z.coerce.number().int().positive('Quantity must be greater than zero'),
  unit_cost_kobo: z.coerce.number().nonnegative('Unit cost must be zero or more'),
});

export const ReceiveStockPage = () => {
  const { addToast } = useToast();
  const queryClient = useQueryClient();

  const [supplier, setSupplier] = useState('');
  const [deliveryDate, setDeliveryDate] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState('');
  const [lines, setLines] = useState<ReceiveStockLine[]>([{ drug_id: '', batch_number: '', expiry_date: '', quantity: 1, unit_cost_kobo: 0 }]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [lineErrors, setLineErrors] = useState<Record<number, string[]>>({});

  const [allDrugs, setAllDrugs] = useState<Array<{ id: string; name: string; strength: string; form: string }>>([]);

  const { data: catalogData } = useQuery({
    queryKey: ['drugs', 'catalog-for-receive'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('drugs')
        .select('id, name, strength, form')
        .eq('is_active', true)
        .order('name', { ascending: true });
      if (error) throw error;
      return (data ?? []) as Array<{ id: string; name: string; strength: string; form: string }>;
    },
    staleTime: 1000 * 60 * 5,
  });

  React.useEffect(() => {
    setAllDrugs(catalogData ?? []);
  }, [catalogData]);

  const useReceive = useReceiveStock();

  const addLine = () => {
    setLines([...lines, { drug_id: '', batch_number: '', expiry_date: '', quantity: 1, unit_cost_kobo: 0 }]);
    setLineErrors({});
  };

  const removeLine = (index: number) => {
    setLines(lines.filter((_, i) => i !== index));
    setLineErrors((prev) => {
      const next = { ...prev };
      delete next[index];
      // Re-key remaining errors
      const rekeyed: Record<number, string[]> = {};
      Object.keys(next).forEach((k) => {
        rekeyed[Number(k) < index ? Number(k) : Number(k) - 1] = next[Number(k)];
      });
      return rekeyed;
    });
  };

  const updateLine = (index: number, field: keyof ReceiveStockLine, value: string | number) => {
    setLines(lines.map((l, i) => (i === index ? { ...l, [field]: value } : l)));
    setLineErrors((prev) => {
      const next = { ...prev };
      delete next[index];
      return next;
    });
  };

  const validate = (): boolean => {
    const errors: Record<number, string[]> = {};
    let valid = true;
    lines.forEach((line, i) => {
      const res = lineSchema.safeParse(line);
      if (!res.success) {
        valid = false;
        errors[i] = res.error.issues.map((e) => e.message);
      }
    });
    setLineErrors(errors);
    if (!supplier.trim()) {
      addToast('Supplier is required.', 'error');
      valid = false;
    }
    if (!deliveryDate) {
      addToast('Delivery date is required.', 'error');
      valid = false;
    }
    if (!idempotencyKey.trim()) {
      addToast('Idempotency key is required.', 'error');
      valid = false;
    }
    return valid;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    setIsSubmitting(true);
    try {
      await useReceive.mutateAsync({
        supplier: supplier.trim(),
        deliveryDate,
        lines,
        idempotencyKey: idempotencyKey.trim(),
      });
      addToast(`Received ${lines.length} line(s).`, 'success');
      // Reset form
      setSupplier('');
      setDeliveryDate('');
      setIdempotencyKey('');
      setLines([{ drug_id: '', batch_number: '', expiry_date: '', quantity: 1, unit_cost_kobo: 0 }]);
      setLineErrors({});
      // Invalidate stock queries so the UI reflects the new batches
      queryClient.invalidateQueries({ queryKey: ['stock', 'batches'] });
      queryClient.invalidateQueries({ queryKey: ['stock', 'overview'] });
      queryClient.invalidateQueries({ queryKey: ['stock', 'expiring'] });
      queryClient.invalidateQueries({ queryKey: ['stock', 'expired'] });
      queryClient.invalidateQueries({ queryKey: ['drugs', 'catalog'] });
    } catch (err: any) {
      addToast(err.message || 'Failed to receive stock. You can retry with the same idempotency key.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const isLoading = useReceive.isPending;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Receive Stock</h1>
          <p className="text-sm text-muted-foreground">
            Record a delivery: supplier, delivery date, drug lines with batch &amp; expiry.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <section className="p-4 border rounded-card bg-card space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Input
              label="Supplier"
              value={supplier}
              onChange={(e) => setSupplier(e.target.value)}
              required
            />
            <Input
              label="Delivery date"
              type="date"
              value={deliveryDate}
              onChange={(e) => setDeliveryDate(e.target.value)}
              required
            />
            <Input
              label="Idempotency key"
              value={idempotencyKey}
              onChange={(e) => setIdempotencyKey(e.target.value)}
              placeholder="e.g. REC-2026-11-13-001"
              required
            />
          </div>
          <p className="text-xs text-muted-foreground">
            The idempotency key makes this delivery exactly once — retrying with the same key
            won&apos;t create duplicate batches.
          </p>
        </section>

        {/* Drug lines */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Delivery lines</h2>
            <Button type="button" size="sm" onClick={addLine}>
              + Add line
            </Button>
          </div>
          {lines.length === 0 ? (
            <EmptyState title="No lines" description="Add at least one delivery line." />
          ) : (
            <Table
              columns={[
                { header: 'Drug', accessor: 'drug' },
                { header: 'Batch #', accessor: 'batch' },
                { header: 'Expiry', accessor: 'expiry' },
                { header: 'Qty', accessor: 'qty' },
                { header: 'Unit cost (₦)', accessor: 'cost' },
                { header: 'Action', accessor: 'action' },
              ]}
              data={lines.map((line, i) => {
                const errs = lineErrors[i] ?? [];
                return {
                  ...line,
                  drug: (
                    <select
                      value={line.drug_id}
                      onChange={(e) => updateLine(i, 'drug_id', e.target.value)}
                      className="px-3 py-2 rounded-control border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 w-full"
                    >
                      <option value="">Select a drug</option>
                      {allDrugs.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name} — {d.strength} · {d.form}
                        </option>
                      ))}
                    </select>
                  ),
                  batch: (
                    <Input
                      label="Batch number"
                      value={line.batch_number}
                      onChange={(e) => updateLine(i, 'batch_number', e.target.value)}
                      error={errs.includes('Batch number is required') ? 'Batch number is required' : undefined}
                    />
                  ),
                  expiry: (
                    <Input
                      label="Expiry date"
                      type="date"
                      value={line.expiry_date}
                      onChange={(e) => updateLine(i, 'expiry_date', e.target.value)}
                      error={errs.includes('Expiry date is required') ? 'Expiry date is required' : undefined}
                    />
                  ),
                  qty: (
                    <Input
                      label="Quantity"
                      type="number"
                      value={String(line.quantity)}
                      onChange={(e) => updateLine(i, 'quantity', e.target.value)}
                      error={errs.some((e) => e.includes('Quantity')) ? errs.find((e) => e.includes('Quantity')) : undefined}
                    />
                  ),
                  cost: (
                    <Input
                      label="Unit cost (₦)"
                      type="number"
                      value={String(line.unit_cost_kobo)}
                      onChange={(e) => updateLine(i, 'unit_cost_kobo', e.target.value)}
                      error={errs.some((e) => e.includes('Unit cost')) ? errs.find((e) => e.includes('Unit cost')) : undefined}
                    />
                  ),
                  action: (
                    <Button variant="ghost" size="sm" onClick={() => removeLine(i)} disabled={lines.length === 1}>
                      Remove
                    </Button>
                  ),
                };
              })}
            />
          )}
        </section>

        <div className="flex justify-end">
          <Button
            type="submit"
            className="w-full md:w-auto"
            isLoading={isSubmitting || isLoading}
            disabled={isSubmitting || isLoading}
          >
            Receive stock
          </Button>
        </div>
      </form>

      {isLoading && <LoadingSpinner />}
    </div>
  );
};
