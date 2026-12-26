import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  Table,
  Badge,
  Button,
  Input,
  EmptyState,
  LoadingSpinner,
} from '../../../components/ui';
import { useStockOverview } from '../usePharmacy';
import { formatNaira } from '../../../lib/formatters';
import type { StockStatus } from '../types';

/** Stage 4 Task 11 — Stock list screen.
 * Server-side search + filter chips + pagination (25) + skeleton rows.
 * Columns: drug / strength / form / count / unit price / reorder level / status / nearest expiry.
 */
export const StockListPage = () => {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState<string | null>(null);
  const isOwner = (window as any).userRole === 'owner';
  const [statusFilter, setStatusFilter] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 25;
  const { data: rows = [], isLoading, error } = useStockOverview(search, statusFilter, page, PAGE_SIZE);

  // Count pages optimistically (RPC returns up to page_size rows; if we got a full page,
  // assume there may be more — the UI shows Next only when a full page came back).
  const hasNext = (rows?.length ?? 0) === PAGE_SIZE;

  const filters: Array<{ key: string | null; label: string }> = [
    { key: null, label: 'All' },
    { key: 'out', label: 'Out' },
    { key: 'low', label: 'Low' },
    { key: 'in_stock', label: 'In stock' },
    { key: 'expiring', label: 'Expiring soon' },
    { key: 'expired', label: 'Expired' },
  ];

  const variantFor = (status: StockStatus) => {
    switch (status) {
      case 'out': return 'error';
      case 'low': return 'warning';
      default: return 'success';
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Stock List</h1>
          <p className="text-sm text-muted-foreground">
            Search drugs, filter by stock status, paginate 25 per page.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={() => setPage(1)} disabled={page === 1} size="sm">
            ← Prev
          </Button>
          <Button onClick={() => setPage((p) => p + 1)} disabled={!hasNext} size="sm">
            Next →
          </Button>
          {isOwner && (
            <>
              <Button
                onClick={() => {
                  window.history.pushState({}, '', '/pharmacy/receive');
                  window.dispatchEvent(new PopStateEvent('popstate'));
                }}
                size="sm"
              >
                Receive stock
              </Button>
              <Button
                onClick={() => {
                  window.history.pushState({}, '', '/pharmacy/add-drug');
                  window.dispatchEvent(new PopStateEvent('popstate'));
                }}
                size="sm"
              >
                Add drug
              </Button>
            </>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Input
          placeholder="Search by drug name..."
          className="max-w-sm"
          value={search ?? ''}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
        {filters.map((f) => (
          <Button
            key={f.label}
            variant="ghost"
            size="sm"
            onClick={() => {
              setStatusFilter(f.key);
              setPage(1);
            }}
            className={`rounded-control ${statusFilter === f.key ? 'bg-primary text-primary-foreground' : ''}`}
          >
            {f.label}
          </Button>
        ))}
      </div>

      {isLoading ? (
        <LoadingSpinner />
      ) : error ? (
        <div className="p-4 border border-destructive/30 bg-destructive/5 rounded-card text-destructive text-sm space-y-2">
          <strong>Error loading stock:</strong> {error.message}
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setPage(1);
              queryClient.invalidateQueries({ queryKey: ['stock', 'overview'] });
            }}
          >
            Retry
          </Button>
        </div>
      ) : (rows?.length ?? 0) === 0 ? (
        <EmptyState
          title="No drugs found"
          description={
            statusFilter
              ? `No drugs match the "${filters.find((f) => f.key === statusFilter)?.label}" filter.`
              : 'Try adjusting your search.'
          }
          action={
            <Button onClick={() => { setSearch(null); setStatusFilter(null); setPage(1); }}>
              Clear filters
            </Button>
          }
        />
      ) : (
        <Table
          columns={[
            { header: 'Drug', accessor: 'name' },
            { header: 'Strength', accessor: 'strength' },
            { header: 'Form', accessor: 'form' },
            { header: 'Count', accessor: 'on_hand' },
            { header: 'Unit Price', accessor: 'unit_price_naira' },
            { header: 'Reorder Level', accessor: 'reorder_level' },
            { header: 'Status', accessor: 'status' },
            { header: 'Nearest expiry', accessor: 'nearest_expiry' },
          ]}
          data={rows.map((row) => {
            const status = row.status as StockStatus;
            const isExpired =
              row.nearest_expiry && new Date(row.nearest_expiry) < new Date(new Date().setHours(0, 0, 0, 0));
            return {
              ...row,
              name: (
                <div className="flex flex-col gap-1">
                  <span className="font-medium">{row.name}</span>
                  <span className="text-xs text-muted-foreground">{row.strength} · {row.form}</span>
                </div>
              ),
              strength: row.strength,
              form: row.form,
              on_hand: String(row.on_hand),
              unit_price_naira: formatNaira(row.unit_price_naira),
              reorder_level: String(row.reorder_level),
              status: (
                <Badge variant={variantFor(status)}>
                  {status === 'out' ? 'Out of stock' : status === 'low' ? 'Low stock' : 'In stock'}
                </Badge>
              ),
              nearest_expiry: (
                <span className={`text-xs font-medium ${isExpired ? 'text-error' : 'text-muted-foreground'}`}>
                  {row.nearest_expiry ? new Date(row.nearest_expiry).toLocaleDateString() : '—'}
                </span>
              ),
            };
          })}
        />
      )}

      <div className="flex items-center gap-4 text-xs text-muted-foreground mt-2">
        <span>Showing page {page}</span>
        <span>
          {(rows?.length ?? 0)} drug{(rows?.length ?? 0) !== 1 ? 's' : ''} on this page
        </span>
      </div>
    </div>
  );
};
