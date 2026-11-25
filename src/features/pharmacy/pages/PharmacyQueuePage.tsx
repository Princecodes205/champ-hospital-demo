import { useState, useMemo } from 'react';
import { Table, Badge, EmptyState, LoadingSpinner, Button, useToast } from '../../../components/ui';
import { usePharmacyQueue } from '../usePharmacy';
import type { PharmacyQueueTab, PharmacyQueueItem } from '../types';
import { PHARMACY_QUEUE_TABS } from '../types';

export const PharmacyQueuePage = ({
  onVisitClick,
}: {
  onVisitClick?: (visit: PharmacyQueueItem) => void;
}) => {
  const [tab, setTab] = useState<PharmacyQueueTab>('ready');
  const { queue, isLoading, error } = usePharmacyQueue();
  const { addToast } = useToast();

  if (error) {
    addToast(error.message || 'Failed to load pharmacy queue.', 'error');
  }

  const tabs: PharmacyQueueTab[] = ['ready', 'awaiting-payment', 'dispensed-today'];

  const filtered = useMemo(() => {
    const now = new Date();
    const today = now.toISOString().slice(0, 10);

    return (queue ?? []).filter(item => {
      const allDispensed = item.items.length > 0 && item.items.every(i => i.dispensed);
      const anyUndispensed = item.items.some(i => !i.dispensed);

      if (tab === 'ready') return item.payment_status === 'paid' && anyUndispensed;
      if (tab === 'awaiting-payment') return item.payment_status === 'unpaid';
      if (tab === 'dispensed-today') return allDispensed && item.created_at.slice(0, 10) === today;
      return true;
    })
    // Most recent visit first (newest created_at at the top), so the
    // most recently completed prescription is dispensed first.
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }, [queue, tab]);

  const formatWaitTime = (createdAt: string) => {
    const now = new Date();
    const created = new Date(createdAt);
    const diffMs = now.getTime() - created.getTime();
    const diffMins = Math.floor(diffMs / (1000 * 60));

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins} min`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours} hour${diffHours > 1 ? 's' : ''}`;
    // Over 24 hours: show the date instead of hours.
    return created.toISOString().slice(0, 10);
  };

  const statusBadge = (status: string) => {
    switch (status) {
      case 'paid': return <Badge variant="success">Paid</Badge>;
      case 'unpaid': return <Badge variant="warning">Awaiting payment</Badge>;
      case 'void': return <Badge variant="neutral">Void</Badge>;
      default: return <Badge variant="neutral">{status}</Badge>;
    }
  };

  const columns = [
    { header: 'Patient', accessor: 'patient_name' },
    { header: 'No.', accessor: 'patient_number' },
    { header: 'Prescribed Drugs', accessor: 'drugs' },
    { header: 'Items', accessor: 'itemCount' },
    { header: 'Payment', accessor: 'payment_status' },
    { header: 'Time waiting', accessor: 'time_waiting' },
  ];

  const tableData = filtered.map(v => {
    const dispensedCount = v.items.filter(i => i.dispensed).length;
    const drugsList = v.items.map(i => (
      <div key={i.prescription_item_id} className="text-xs text-foreground leading-none">
        {i.drug_name}{i.strength ? ` (${i.strength})` : ''}
        <div className="text-[10px] text-muted-foreground">
          {i.dose} • {i.frequency} • {i.duration || '—'} • Qty {i.quantity}
        </div>
      </div>
    ));
    return {
      ...v,
      patient_name: (
        <div className="flex flex-col cursor-pointer hover:text-primary" onClick={() => onVisitClick?.(v)}>
          <span className="font-medium">{v.patient_name}</span>
          <span className="text-xs text-muted-foreground">#{v.patient_number}</span>
        </div>
      ),
      drugs: (
        <div className="space-y-1">
          {drugsList.length > 0 ? drugsList : <span className="text-xs text-muted-foreground italic">—</span>}
        </div>
      ),
      itemCount: (
        <span className="text-sm text-foreground">
          {dispensedCount}/{v.items.length}
        </span>
      ),
      payment_status: statusBadge(v.payment_status),
      time_waiting: formatWaitTime(v.created_at),
    };
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Pharmacy Queue</h1>
          <p className="text-sm text-muted-foreground">
            Prescriptions ready for dispensing and payment tracking
          </p>
        </div>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-2">
        {tabs.map(t => (
          <Button
            key={t}
            variant="ghost"
            size="sm"
            onClick={() => setTab(t)}
            className={`rounded-control ${tab === t ? 'bg-primary text-primary-foreground' : ''}`}
          >
            {PHARMACY_QUEUE_TABS[t]}
          </Button>
        ))}
      </div>

      {isLoading ? (
        <LoadingSpinner />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No prescriptions in this queue"
          description={`No visits match the "${PHARMACY_QUEUE_TABS[tab]}" filter.`}
        />
      ) : (
        <Table columns={columns} data={tableData} />
      )}
    </div>
  );
};
