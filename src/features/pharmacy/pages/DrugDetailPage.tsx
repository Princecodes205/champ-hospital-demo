import { useState } from 'react';
import {
  Table,
  Badge,
  Button,
  Dialog,
  Input,
  EmptyState,
  LoadingSpinner,
  useToast,
} from '../../../components/ui';
import { supabase } from '../../../lib/supabase';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAdjustStock, useUpdateDrug, useSetDrugPrice } from '../usePharmacy';
import type { StockMovement } from '../types';
import { STOCK_MOVEMENT_LABELS } from '../types';

type AdjustmentType = 'adjust_damaged' | 'adjust_expired' | 'adjust_count' | 'adjust_other';

/** Stage 4 Task 12 — Drug detail screen.
 * Batches table, paginated movement history, Adjust stock dialog.
 * Owner sees edit details / selling price / reorder level and Deactivate.
 */
export const DrugDetailPage = ({
  drugId,
  drug,
}: {
  drugId: string;
  drug: {
    id: string;
    name: string;
    strength: string;
    form: string;
    unit_price_naira: number;
    is_active: boolean;
  };
}) => {
  const queryClient = useQueryClient();
  const { addToast } = useToast();

  const [page, setPage] = useState(1);
  const PAGE_SIZE = 25;

  const [adjustOpen, setAdjustOpen] = useState(false);
  const [adjustBatchId, setAdjustBatchId] = useState<string | null>(null);
  const [adjustType, setAdjustType] = useState<AdjustmentType>('adjust_damaged');
  const [adjustQuantity, setAdjustQuantity] = useState('');
  const [adjustReason, setAdjustReason] = useState('');
  const [adjusting, setAdjusting] = useState(false);

  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState(drug.name);
  const [editStrength, setEditStrength] = useState(drug.strength);
  const [editForm, setEditForm] = useState(drug.form);
  const [editIsActive, setEditIsActive] = useState(drug.is_active);

  const [priceOpen, setPriceOpen] = useState(false);
  const [priceValue, setPriceValue] = useState(String(drug.unit_price_naira));

  const useAdjust = useAdjustStock();
  const useUpdate = useUpdateDrug();
  const useSetPrice = useSetDrugPrice();

  const { data: batches, isLoading: batchesLoading } = useQuery({
    queryKey: ['stock', 'batches', drugId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('stock_batches')
        .select('*')
        .eq('drug_id', drugId)
        .order('expiry_date', { ascending: true });
      if (error) throw error;
      return (data ?? []) as Array<{
        id: string;
        batch_number: string;
        expiry_date: string;
        quantity_received: number;
        quantity_remaining: number;
        unit_cost_kobo: number;
        supplier: string | null;
        received_at: string;
      }>;
    },
    staleTime: 1000 * 30,
  });

  const { data: movements, isLoading: movementsLoading } = useQuery({
    queryKey: ['stock', 'movements', drugId, page, PAGE_SIZE],
    queryFn: async () => {
      const offset = (page - 1) * PAGE_SIZE;
      const { data, error, count } = await supabase
        .from('stock_movements')
        .select('*, batches(batch_number)', { count: 'exact' })
        .eq('drug_id', drugId)
        .order('created_at', { ascending: false })
        .range(offset, offset + PAGE_SIZE - 1);
      if (error) throw error;
      return { data: (data ?? []) as StockMovement[], count: count ?? 0 };
    },
    staleTime: 1000 * 30,
  });

  const totalPages = movements ? Math.ceil(movements.count / PAGE_SIZE) : 1;

  const handleAdjustStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustBatchId) return;
    if (!adjustReason.trim()) {
      addToast('A reason is required.', 'error');
      return;
    }
    const qty = parseInt(adjustQuantity, 10);
    if (!qty || qty <= 0) {
      addToast('Enter a valid quantity.', 'error');
      return;
    }
    setAdjusting(true);
    try {
      await useAdjust.mutateAsync({
        batch_id: adjustBatchId,
        type: adjustType,
        quantity: qty,
        reason: adjustReason,
      });
      addToast('Stock adjusted.', 'success');
      setAdjustOpen(false);
      setAdjustQuantity('');
      setAdjustReason('');
      queryClient.invalidateQueries({ queryKey: ['stock', 'batches'] });
      queryClient.invalidateQueries({ queryKey: ['stock', 'movements', drugId] });
      queryClient.invalidateQueries({ queryKey: ['stock', 'overview'] });
    } catch (err: any) {
      addToast(err.message || 'Failed to adjust stock.', 'error');
    } finally {
      setAdjusting(false);
    }
  };

  const handleUpdateDrug = async (e: React.FormEvent) => {
    e.preventDefault();
    setEditIsActive(editIsActive);
    try {
      await useUpdate.mutateAsync({
        id: drugId,
        name: editName.trim(),
        strength: editStrength.trim(),
        form: editForm.trim(),
        isActive: editIsActive,
      });
      addToast('Drug updated.', 'success');
      setEditOpen(false);
      queryClient.invalidateQueries({ queryKey: ['drugs', 'catalog'] });
      queryClient.invalidateQueries({ queryKey: ['stock', 'overview'] });
    } catch (err: any) {
      addToast(err.message || 'Failed to update drug.', 'error');
    }
  };

  const handleSetPrice = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseInt(priceValue, 10);
    if (!val || val < 0) {
      addToast('Enter a valid price.', 'error');
      return;
    }
    try {
      await useSetPrice.mutateAsync({ id: drugId, unitPriceNaira: val });
      addToast('Selling price updated.', 'success');
      setPriceOpen(false);
      setPriceValue(String(val));
      queryClient.invalidateQueries({ queryKey: ['drugs', 'catalog'] });
      queryClient.invalidateQueries({ queryKey: ['stock', 'overview'] });
    } catch (err: any) {
      addToast(err.message || 'Failed to update price.', 'error');
    }
  };

  const isOwner = (window as any).userRole === 'owner';

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">{drug.name}</h1>
          <p className="text-sm text-muted-foreground">
            {drug.strength} · {drug.form} ·
            <span className={`font-medium ${drug.is_active ? 'text-emerald-700' : 'text-muted-foreground'}`}>
              {drug.is_active ? 'Active' : 'Inactive'}
            </span>
          </p>
        </div>
        <div className="flex gap-2">
          {isOwner && drug.is_active && (
            <Button variant="ghost" size="sm" onClick={() => setPriceOpen(true)}>
              Edit price
            </Button>
          )}
          {isOwner && (
            <Button variant="ghost" size="sm" onClick={() => setEditOpen(true)}>
              Edit details
            </Button>
          )}
          {isOwner && drug.is_active && (
            <Button variant="danger" size="sm" onClick={() => setEditOpen(true)}>
              Deactivate
            </Button>
          )}
        </div>
      </div>

      {/* Summary tiles */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="p-4 border rounded-card bg-card">
          <p className="text-xs text-muted-foreground">On hand</p>
          <p className="text-lg font-medium">
            {batches ? batches.reduce((sum, b) => sum + b.quantity_remaining, 0) : 0}
          </p>
        </div>
        <div className="p-4 border rounded-card bg-card">
          <p className="text-xs text-muted-foreground">Selling price</p>
          <p className="text-lg font-medium">{drug.unit_price_naira}</p>
        </div>
        <div className="p-4 border rounded-card bg-card">
          <p className="text-xs text-muted-foreground">Batches</p>
          <p className="text-lg font-medium">{batches ? batches.length : 0}</p>
        </div>
      </div>

      {/* Batches table */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Batches (FEFO order)</h2>
        </div>
        {batchesLoading ? (
          <div className="h-48 flex items-center justify-center"><LoadingSpinner /></div>
        ) : batches?.length === 0 ? (
          <EmptyState title="No batches" description="No stock batches have been received for this drug." />
        ) : (
          <Table
            columns={[
              { header: 'Batch #', accessor: 'batch_number' },
              { header: 'Expiry', accessor: 'expiry_date' },
              { header: 'Received', accessor: 'received_qty' },
              { header: 'Remaining', accessor: 'remaining' },
              { header: 'Unit cost', accessor: 'unit_cost' },
              { header: 'Supplier', accessor: 'supplier' },
            ]}
            data={(batches ?? []).map((b) => ({
              ...b,
              batch_number: <span className="font-medium">{b.batch_number}</span>,
              expiry_date: (
                <span className={`text-xs font-medium ${new Date(b.expiry_date) < new Date(new Date().setHours(0,0,0,0)) ? 'text-error' : 'text-muted-foreground'}`}>
                  {new Date(b.expiry_date).toLocaleDateString()}
                </span>
              ),
              received_qty: String(b.quantity_received),
              remaining: (
                <Badge
                  variant={b.quantity_remaining === 0 ? 'error' : 'neutral'}
                >
                  {b.quantity_remaining}
                </Badge>
              ),
              unit_cost: `${b.unit_cost_kobo}`,
              supplier: b.supplier || '—',
              action: (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setAdjustBatchId(b.id);
                    setAdjustType('adjust_damaged');
                    setAdjustQuantity('');
                    setAdjustReason('');
                    setAdjustOpen(true);
                  }}
                  disabled={b.quantity_remaining === 0}
                >
                  Adjust
                </Button>
              ),
            }))}
          />
        )}
      </section>

      {/* Movement history */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Movement history</h2>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span>Page {page} of {totalPages}</span>
            <Button variant="ghost" size="sm" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1}>
              Prev
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page === totalPages || totalPages === 0}>
              Next
            </Button>
          </div>
        </div>
        {movementsLoading ? (
          <div className="h-48 flex items-center justify-center"><LoadingSpinner /></div>
        ) : movements?.data.length === 0 ? (
          <EmptyState title="No movements" description="No stock movements recorded for this drug yet." />
        ) : (
          <Table
            columns={[
              { header: 'Type', accessor: 'type' },
              { header: 'Delta', accessor: 'delta' },
              { header: 'Reason', accessor: 'reason' },
              { header: 'Batch', accessor: 'batch' },
              { header: 'By', accessor: 'by' },
              { header: 'When', accessor: 'when' },
            ]}
            data={(movements?.data ?? []).map((m) => {
              const batchInfo = (m as any).batches;
              return {
                ...m,
                type: <span className="text-xs font-medium">{STOCK_MOVEMENT_LABELS[m.type as keyof typeof STOCK_MOVEMENT_LABELS] || m.type}</span>,
                delta: (
                  <span className={`font-medium ${m.quantity_delta > 0 ? 'text-emerald-700' : 'text-error'}`}>
                    {m.quantity_delta > 0 ? '+' : ''}{m.quantity_delta}
                  </span>
                ),
                reason: m.reason,
                batch: batchInfo?.batch_number || '—',
                by: m.created_by || '—',
                when: new Date(m.created_at).toLocaleString(),
              };
            })}
          />
        )}
      </section>

      {/* Adjust stock dialog */}
      <Dialog isOpen={adjustOpen} onClose={() => setAdjustOpen(false)} title="Adjust stock">
        <form onSubmit={handleAdjustStock} className="space-y-4">
          <Input
            label="Reason (required)"
            value={adjustReason}
            onChange={(e) => setAdjustReason(e.target.value)}
            required
          />
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <select
              value={adjustType}
              onChange={(e) => setAdjustType(e.target.value as AdjustmentType)}
              className="px-3 py-2 rounded-control border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
            >
              <option value="adjust_damaged">Damaged</option>
              <option value="adjust_expired">Expired</option>
              <option value="adjust_count">Count adjustment</option>
              <option value="adjust_other">Other adjustment</option>
            </select>
            <Input
              label="Quantity"
              type="number"
              value={adjustQuantity}
              onChange={(e) => setAdjustQuantity(e.target.value)}
              required
            />
          </div>
          <p className="text-xs text-muted-foreground">
            Reduces the batch&apos;s remaining quantity. Cannot exceed what&apos;s remaining.
          </p>
          <div className="flex justify-end gap-3 pt-4">
            <Button variant="ghost" onClick={() => setAdjustOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={adjusting}>
              Adjust stock
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Edit drug details dialog (owner) */}
      <Dialog isOpen={editOpen} onClose={() => setEditOpen(false)} title="Edit drug details">
        <form onSubmit={handleUpdateDrug} className="space-y-4">
          <Input label="Name" value={editName} onChange={(e) => setEditName(e.target.value)} required />
          <Input label="Strength" value={editStrength} onChange={(e) => setEditStrength(e.target.value)} required />
          <Input label="Form" value={editForm} onChange={(e) => setEditForm(e.target.value)} required />
          <div className="flex items-center gap-3">
            <input
              id="is-active"
              type="checkbox"
              checked={editIsActive}
              onChange={(e) => setEditIsActive(e.target.checked)}
              className="rounded-control border bg-background text-foreground focus:ring-2 focus:ring-primary/50"
            />
            <label htmlFor="is-active" className="text-sm text-foreground">
              Active
            </label>
          </div>
          <div className="flex justify-end gap-3 pt-4">
            <Button variant="ghost" onClick={() => setEditOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant={editIsActive ? undefined : 'danger'}>
              {editIsActive ? 'Save changes' : 'Deactivate drug'}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Edit price dialog (owner) */}
      <Dialog isOpen={priceOpen} onClose={() => setPriceOpen(false)} title="Set selling price">
        <form onSubmit={handleSetPrice} className="space-y-4">
          <Input
            label="Unit price (₦)"
            type="number"
            value={priceValue}
            onChange={(e) => setPriceValue(e.target.value)}
            required
          />
          <p className="text-xs text-muted-foreground">
            Price changes affect future invoices only; existing invoices keep their snapshot price.
          </p>
          <div className="flex justify-end gap-3 pt-4">
            <Button variant="ghost" onClick={() => setPriceOpen(false)}>Cancel</Button>
            <Button type="submit">Save price</Button>
          </div>
        </form>
      </Dialog>

    </div>
  );
};
