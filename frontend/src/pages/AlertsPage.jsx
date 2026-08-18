import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import clsx from 'clsx';
import { Bell, ShoppingCart, XCircle, RotateCcw, Mail } from 'lucide-react';
import { listAlerts, updateAlertStatus } from '../api/alerts';
import { sendDigest } from '../api/notifications';
import { useAuth } from '../hooks/useAuth';
import PageHeader from '../components/ui/PageHeader';
import DataTable from '../components/ui/DataTable';
import Button from '../components/ui/Button';
import { AlertStatusBadge } from '../components/ui/Badge';
import { formatNumber, formatDateTime } from '../utils/format';

const TABS = [
  { key: 'open', label: 'Open' },
  { key: 'ordered', label: 'Ordered' },
  { key: 'dismissed', label: 'Dismissed' },
  { key: '', label: 'All' },
];

export default function AlertsPage() {
  const { hasRole } = useAuth();
  const canAct = hasRole('admin', 'warehouse_staff');
  const canSendDigest = hasRole('admin');
  const queryClient = useQueryClient();
  const [tab, setTab] = useState('open');

  const { data: alerts = [], isLoading, isFetching } = useQuery({
    queryKey: ['alerts', { status: tab }],
    queryFn: () => listAlerts(tab ? { status: tab } : {}),
  });

  const mutation = useMutation({
    mutationFn: ({ id, status }) => updateAlertStatus(id, status),
    onSuccess: (_, variables) => {
      toast.success(`Alert marked as ${variables.status}`);
      queryClient.invalidateQueries({ queryKey: ['alerts'] });
    },
    onError: (err) => toast.error(err.message),
  });

  const digestMutation = useMutation({
    mutationFn: () => sendDigest(),
    onSuccess: (data) => {
      const summary = `${data.alertCount} open alert(s), ${data.expiredCount} expired, ${data.expiringCount} expiring soon`;
      toast.success(
        data.previewUrl ? (
          <span>
            Digest sent to {data.to} — {summary}.{' '}
            <a href={data.previewUrl} target="_blank" rel="noreferrer" className="font-medium text-accent underline">
              View sent email
            </a>
          </span>
        ) : (
          `Digest sent to ${data.to} — ${summary}`
        ),
        { duration: 10000 }
      );
    },
    onError: (err) => toast.error(err.message, { duration: 8000 }),
  });

  const columns = [
    {
      key: 'product_name',
      header: 'Product',
      render: (a) => (
        <div>
          <p className="font-medium text-ink">{a.product_name}</p>
          <p className="text-xs text-ink-muted">{a.sku}</p>
        </div>
      ),
    },
    { key: 'warehouse_name', header: 'Warehouse' },
    {
      key: 'current_quantity',
      header: 'On hand / Min',
      align: 'right',
      numeric: true,
      render: (a) => (
        <span>
          <span className="font-medium text-critical">{formatNumber(a.current_quantity)}</span>
          <span className="text-ink-muted"> / {formatNumber(a.min_stock)}</span>
        </span>
      ),
    },
    { key: 'triggered_at', header: 'Triggered', render: (a) => <span className="text-ink-muted">{formatDateTime(a.triggered_at)}</span> },
    { key: 'status', header: 'Status', render: (a) => <AlertStatusBadge status={a.status} /> },
  ];

  if (canAct) {
    columns.push({
      key: 'actions',
      header: '',
      align: 'right',
      render: (a) => (
        <div className="flex justify-end gap-1.5">
          {a.status !== 'ordered' && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => mutation.mutate({ id: a.id, status: 'ordered' })}
              loading={mutation.isPending && mutation.variables?.id === a.id && mutation.variables?.status === 'ordered'}
            >
              <ShoppingCart size={13} /> Mark ordered
            </Button>
          )}
          {a.status !== 'dismissed' && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => mutation.mutate({ id: a.id, status: 'dismissed' })}
              loading={mutation.isPending && mutation.variables?.id === a.id && mutation.variables?.status === 'dismissed'}
            >
              <XCircle size={13} /> Dismiss
            </Button>
          )}
          {a.status !== 'open' && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => mutation.mutate({ id: a.id, status: 'open' })}
              loading={mutation.isPending && mutation.variables?.id === a.id && mutation.variables?.status === 'open'}
            >
              <RotateCcw size={13} /> Reopen
            </Button>
          )}
        </div>
      ),
    });
  }

  return (
    <div>
      <PageHeader
        title="Reorder Alerts"
        description="Auto-raised whenever a goods issue drops stock to or below its minimum."
        action={
          canSendDigest && (
            <Button variant="secondary" onClick={() => digestMutation.mutate()} loading={digestMutation.isPending}>
              <Mail size={16} /> Send test digest
            </Button>
          )
        }
      />

      <div className="mb-4 flex gap-1 rounded-xl border border-border bg-surface p-1 sm:inline-flex">
        {TABS.map((t) => (
          <button
            key={t.key || 'all'}
            type="button"
            onClick={() => setTab(t.key)}
            className={clsx(
              'flex-1 rounded-lg px-4 py-1.5 text-sm font-medium transition-colors sm:flex-none',
              tab === t.key ? 'bg-accent text-accent-ink' : 'text-ink-secondary hover:bg-page'
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      <DataTable
        columns={columns}
        rows={alerts}
        isLoading={isLoading}
        isRefreshing={isFetching && !isLoading}
        emptyIcon={Bell}
        emptyTitle={tab === 'open' ? 'No open alerts — stock is healthy' : 'No alerts in this view'}
        keyField="id"
      />
    </div>
  );
}
