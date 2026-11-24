import { useState } from 'react';
import {
  Table,
  Badge,
  Button,
  Input,
  EmptyState,
} from '../../../components/ui';
import { useStockOverview } from '../usePharmacy';
import type { StockStatus } from '../types';

/** Stage 4 Task 11 — Stock list screen.
 * Server-side search + filter chips + pagination (25) + skeleton rows.
 * Columns: drug / strength / form / on hand / reorder level / status / nearest expiry.
 */
export const StockListPage = () => {
  const [search, setSearch] = useState<string | null>(null);
  const isOwner = (window as any).userRole === 'owner';
  const [statusFilter, setStatusFilter] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 25;
  const { data: rows = [], isLoading } = useStockOverview(search, statusFilter, page, PAGE_SIZE);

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
        <div className="space-y-3">
          {[...Array(5)].map((_, i) => (
            <div key={i} className="border rounded-lg p-4 space-y-4">
              <div className="grid grid-cols-7 gap-4 py-2 border-b last:border-0">
                <div className="h-4 w-3/4 bg-muted animate-pulse rounded" />
                <div className="h-4 w-1/2 bg-muted animate-pulse rounded" />
                <div className="h-4 w-1/3 bg-muted animate-pulse rounded" />
                <div className="h-4 w-1/4 bg-muted animate-pulse rounded" />
                <div className="h-4 w-1/5 bg-muted animate-pulse rounded" />
                <div className="h-4 w-1/4 bg-muted animate-pulse rounded" />
                <div className="h-4 w-1/4 bg-muted animate-pulse rounded" />
              </div>
            </div>
          ))}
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
            { header: 'On hand', accessor: 'on_hand' },
            { header: 'Reorder level', accessor: 'reorder_level' },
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
