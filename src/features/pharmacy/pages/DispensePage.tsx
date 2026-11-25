import { useState, useMemo, useCallback, useEffect } from 'react';
import {
  Table,
  Badge,
  Button,
  Dialog,
  EmptyState,
  LoadingSpinner,
  useToast,
} from '../../../components/ui';
import { supabase } from '../../../lib/supabase';
import { useQueryClient, useQuery } from '@tanstack/react-query';
import { useDispenseItem } from '../usePharmacy';
import type { PharmacyQueueItem } from '../types';

/** Stage 4 Task 10 — Dispense page. One visit, all its prescription items. */
export const DispensePage = ({
  visit,
}: {
  visit: PharmacyQueueItem;
}) => {
  const queryClient = useQueryClient();
  const { addToast } = useToast();
  const [pendingItemId, setPendingItemId] = useState<string | null>(null);
  const [dispensingItemId, setDispensingItemId] = useState<string | null>(null);
  const [confirmAllOpen, setConfirmAllOpen] = useState(false);
const [removingItemId, setRemovingItemId] = useState<string | null>(null);
// Local items state so removals reflect immediately without waiting for a server round-trip.
const [localItems, setLocalItems] = useState<PharmacyQueueItem['items']>(() => visit.items);

  const { data: batchesByDrug } = useQuery({
    queryKey: ['stock', 'batches-by-drug', visit.visit_id],
    queryFn: async () => {
      // Load all batches for every drug in this visit (FEFO-ready, non-expired, remaining>0).
      const drugIds = visit.items.map((i) => i.drug_id);
      const { data, error } = await supabase
        .from('stock_batches')
        .select('*, drugs(name)')
        .in('drug_id', drugIds)
        .order('expiry_date', { ascending: true });
      if (error) throw error;
      return (data ?? []) as Array<{
        id: string;
        drug_id: string;
        batch_number: string;
        expiry_date: string;
        quantity_remaining: number;
        unit_cost_kobo: number;
        drugs: { name: string } | null;
      }>;
    },
    enabled: !!visit.items.length,
    staleTime: 1000 * 30,
  });

  const batchesForDrug = useCallback(
    (drugId: string) =>
      (batchesByDrug ?? [])
        .filter((b) => b.drug_id === drugId && b.quantity_remaining > 0)
        .sort((a, b) => new Date(a.expiry_date).getTime() - new Date(b.expiry_date).getTime()),
    [batchesByDrug],
  );

  const totalAvailableForDrug = useCallback(
    (drugId: string) =>
      batchesForDrug(drugId).reduce((sum, b) => sum + b.quantity_remaining, 0),
    [batchesForDrug],
  );

  const useDispense = useDispenseItem();

  // Sync local items with props when the parent refetches (e.g. after dispense).
  useEffect(() => {
    setLocalItems(visit.items);
  }, [visit.items]);

  const items = useMemo(
    () =>
      localItems.map((item) => {
        const batches = batchesForDrug(item.drug_id);
        const available = totalAvailableForDrug(item.drug_id);
        const alreadyDispensed = item.dispensed;
        const sufficient = available >= item.quantity;
        return {
          ...item,
          batches,
          available,
          alreadyDispensed,
          sufficient,
        };
      }),
    [localItems, batchesForDrug, totalAvailableForDrug],
  );

  const allReady = items.some((i) => !i.alreadyDispensed && i.sufficient && visit.payment_status === 'paid');
  const allDispensed = items.every((i) => i.alreadyDispensed);

  const handleDispenseItem = async (item: typeof items[number]) => {
    if (item.alreadyDispensed || !item.sufficient || visit.payment_status !== 'paid') return;
    setDispensingItemId(item.prescription_item_id);
    try {
      await useDispense.mutateAsync(item.prescription_item_id);
      addToast(`Dispensed ${item.quantity} × ${item.drug_name}.`, 'success');
      queryClient.invalidateQueries({ queryKey: ['pharmacy', 'queue'] });
      queryClient.invalidateQueries({ queryKey: ['stock', 'batches'] });
      queryClient.invalidateQueries({ queryKey: ['stock', 'overview'] });
    } catch (err: any) {
      addToast(err.message || 'Failed to dispense item.', 'error');
    } finally {
      setDispensingItemId(null);
    }
  };

  const handleRemoveItem = async (prescriptionItemId: string, drugName: string) => {
    // Optimistic: remove from local state immediately so the UI updates without waiting.
    setLocalItems((prev) => prev.filter((i) => i.prescription_item_id !== prescriptionItemId));

    setRemovingItemId(prescriptionItemId);
    try {
      const { error } = await supabase
        .from('prescription_items')
        .delete()
        .eq('id', prescriptionItemId);
      if (error) throw error;
      addToast(`Removed ${drugName} from prescription.`, 'success');
      queryClient.invalidateQueries({ queryKey: ['pharmacy', 'queue'] });
    } catch (err: any) {
      // Revert on failure.
      setLocalItems(visit.items);
      addToast(err.message || 'Failed to remove item.', 'error');
    } finally {
      setRemovingItemId(null);
    }
  };

  const handleDispenseAll = async () => {
    const ready = items.filter((i) => !i.alreadyDispensed && i.sufficient && visit.payment_status === 'paid');
    if (!ready.length) return;
    // Dispense sequentially to avoid concurrent stock races on the same visit.
    for (const item of ready) {
      setPendingItemId(item.prescription_item_id);
      try {
        await useDispense.mutateAsync(item.prescription_item_id);
      } catch (err: any) {
        addToast(`Failed to dispense ${item.drug_name}: ${err.message}`, 'error');
      }
    }
    setPendingItemId(null);
    addToast(`Dispensed ${ready.length} item(s).`, 'success');
    queryClient.invalidateQueries({ queryKey: ['pharmacy', 'queue'] });
    queryClient.invalidateQueries({ queryKey: ['stock', 'batches'] });
    queryClient.invalidateQueries({ queryKey: ['stock', 'overview'] });
  };

  const isLoadingDispense = items.some((i) => dispensingItemId === i.prescription_item_id || pendingItemId === i.prescription_item_id);

  const allergiesLabel = visit.allergies && visit.allergies.trim() !== '' ? visit.allergies : 'No known allergies';

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Dispense Medication</h1>
          <p className="text-sm text-muted-foreground">
            Visit {visit.visit_id} · {visit.patient_name} (#{visit.patient_number})
          </p>
        </div>
        <div className="flex gap-2">
          {visit.payment_status !== 'paid' && (
            <Button variant="ghost" size="sm" disabled>
              Awaiting payment
            </Button>
          )}
          {allReady && (
            <Button onClick={() => setConfirmAllOpen(true)} className="w-full md:w-auto">
              Dispense all ready items
            </Button>
          )}
          {allDispensed && items.length > 0 && (
            <Button variant="secondary" disabled>
              All dispensed
            </Button>
          )}
        </div>
      </div>

      {/* Patient block — allergies as text label, never colour alone */}
      <section className="p-4 border rounded-card bg-card space-y-2">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-foreground">
              <span className="font-semibold">Patient:</span> {visit.patient_name}
            </p>
            <p className="text-sm text-muted-foreground">
              <span className="font-semibold">No.:</span> {visit.patient_number}
            </p>
          </div>
          <div className="flex flex-col md:flex-row gap-2">
            <span className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium border ${
              visit.allergies && visit.allergies.trim() !== ''
                ? 'border-amber-200 bg-amber-50 text-amber-800'
                : 'border-emerald-200 bg-emerald-50 text-emerald-800'
            }`}>
              {visit.allergies && visit.allergies.trim() !== '' ? '⚠' : '✓'}
              <span className="sr-only">{allergiesLabel}</span>
              {allergiesLabel}
            </span>
            <Badge
              variant={visit.payment_status === 'paid' ? 'success' : 'warning'}
              className="whitespace-nowrap"
            >
              {visit.payment_status === 'paid' ? 'Visit paid' : 'Awaiting payment'}
            </Badge>
          </div>
        </div>
        <p className="text-sm text-muted-foreground">
          {visit.allergies && visit.allergies.trim() !== ''
            ? `Allergies: ${visit.allergies}`
            : 'No allergies recorded.'}
        </p>
      </section>

      {/* Payment gate — plain reason, no colour alone */}
      {visit.payment_status !== 'paid' && (
        <section className="p-4 border border-amber-200 bg-amber-50 rounded-card text-amber-800">
          <p className="text-sm font-medium">
            Cannot dispense: this visit&apos;s invoice has not been paid yet. Ask the nurse to
            record payment, then the item will appear as ready to dispense.
          </p>
        </section>
      )}

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Prescription items</h2>
          <span className="text-xs text-muted-foreground">
            Batches shown in expiry order (FEFO — oldest expiry used first)
          </span>
        </div>

        {isLoadingDispense ? (
          <div className="h-64 flex items-center justify-center"><LoadingSpinner /></div>
        ) : items.length === 0 ? (
          <EmptyState title="No prescription items" description="This visit has no prescribed drugs." />
        ) : (
          <Table
            columns={[
              { header: 'Drug', accessor: 'drug_name' },
              { header: 'Strength / Form', accessor: 'strength_form' },
              { header: 'Qty', accessor: 'qty' },
              { header: 'Stock', accessor: 'stock' },
              { header: 'Batch plan (FEFO)', accessor: 'batch_plan' },
              { header: 'Dispensed', accessor: 'dispensed_state' },
              { header: 'Action', accessor: 'action' },
            ]}
            data={items.map((item) => {
              const batches = item.batches;
              const plan = batches
                .map((b) => `${b.batch_number} · ${b.quantity_remaining} left · expires ${new Date(b.expiry_date).toLocaleDateString()}`)
                .join('; ') || 'No stock';
              return {
                ...item,
                drug_name: (
                  <div className="flex flex-col gap-1">
                    <span className="font-medium">{item.drug_name}</span>
                    <span className="text-xs text-muted-foreground">
                      {item.dose} {item.frequency} · {item.duration || '—'} · {item.instructions || '—'}
                    </span>
                  </div>
                ),
                strength_form: `${item.strength} · ${item.form}`,
                qty: String(item.quantity),
                stock: (
                  <Badge
                    variant={
                      !item.sufficient && !item.alreadyDispensed
                        ? 'error'
                        : item.available === 0
                        ? 'error'
                        : item.available <= 5
                        ? 'warning'
                        : 'success'
                    }
                  >
                    {item.available === 0 ? 'Out of stock' : `${item.available} available`}
                  </Badge>
                ),
                batch_plan: (
                  <div className="text-xs text-muted-foreground max-w-xs">{plan}</div>
                ),
                dispensed_state: item.alreadyDispensed ? (
                  <span className="text-xs text-emerald-700 font-medium">Dispensed</span>
                ) : (
                  <span className="text-xs text-muted-foreground">Pending</span>
                ),
                action: (
                  <div className="flex gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDispenseItem(item)}
                      disabled={
                        item.alreadyDispensed ||
                        !item.sufficient ||
                        visit.payment_status !== 'paid' ||
                        isLoadingDispense ||
                        removingItemId === item.prescription_item_id
                      }
                      isLoading={dispensingItemId === item.prescription_item_id || pendingItemId === item.prescription_item_id}
                    >
                      {item.alreadyDispensed ? 'Done' : !item.sufficient ? 'Insufficient stock' : 'Dispense'}
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={() => handleRemoveItem(item.prescription_item_id, item.drug_name)}
                      disabled={
                        item.alreadyDispensed ||
                        removingItemId === item.prescription_item_id ||
                        isLoadingDispense
                      }
                      isLoading={removingItemId === item.prescription_item_id}
                    >
                      Remove
                    </Button>
                  </div>
                ),
              };
            })}
          />
        )}
      </section>

      <Dialog
        isOpen={confirmAllOpen}
        onClose={() => setConfirmAllOpen(false)}
        title="Dispense all ready items"
      >
        <p className="text-sm text-muted-foreground">
          This will dispense every paid, in-stock item on this visit in sequence. Items that are
          awaiting payment or out of stock will be skipped.
        </p>
        <div className="flex justify-end gap-3 pt-4">
          <Button variant="ghost" onClick={() => setConfirmAllOpen(false)}>
            Cancel
          </Button>
          <Button onClick={handleDispenseAll} isLoading={isLoadingDispense}>
            Confirm dispense all
          </Button>
        </div>
      </Dialog>
    </div>
  );
};
