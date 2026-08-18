import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Package, Wallet, Bell, Warehouse, ArrowRight } from 'lucide-react';
import { listProducts } from '../api/products';
import { listWarehouses } from '../api/warehouses';
import { listAlerts } from '../api/alerts';
import { getAbcAnalysis, getStockAging, getValuation } from '../api/analytics';
import { listMovements } from '../api/movements';
import { aggregateAbcByBand, aggregateAgingBuckets } from '../utils/analytics';
import PageHeader from '../components/ui/PageHeader';
import StatTile from '../components/ui/StatTile';
import { Card, CardHeader } from '../components/ui/Card';
import EmptyState from '../components/ui/EmptyState';
import { MovementTypeBadge } from '../components/ui/Badge';
import AbcBandChart from '../components/charts/AbcBandChart';
import AgingDistributionBar from '../components/charts/AgingDistributionBar';
import { formatCurrency, formatNumber, formatDateTime } from '../utils/format';

function ViewAllLink({ to }) {
  return (
    <Link to={to} className="flex items-center gap-1 text-xs font-medium text-accent hover:text-accent-hover">
      View all <ArrowRight size={12} />
    </Link>
  );
}

export default function DashboardPage() {
  const { data: products = [] } = useQuery({ queryKey: ['products'], queryFn: listProducts });
  const { data: warehouses = [] } = useQuery({ queryKey: ['warehouses'], queryFn: listWarehouses });
  const { data: openAlerts = [] } = useQuery({ queryKey: ['alerts', { status: 'open' }], queryFn: () => listAlerts({ status: 'open' }) });
  const { data: abcRows, isLoading: abcLoading } = useQuery({ queryKey: ['analytics', 'abc'], queryFn: getAbcAnalysis });
  const { data: agingRows, isLoading: agingLoading } = useQuery({ queryKey: ['analytics', 'aging'], queryFn: getStockAging });
  const { data: valuation } = useQuery({ queryKey: ['analytics', 'valuation'], queryFn: getValuation });
  const { data: recentMovements = [] } = useQuery({ queryKey: ['movements', {}], queryFn: () => listMovements() });

  const abcBands = useMemo(() => aggregateAbcByBand(abcRows || []), [abcRows]);
  const agingBuckets = useMemo(() => aggregateAgingBuckets(agingRows || []), [agingRows]);

  return (
    <div>
      <PageHeader title="Dashboard" description="A live snapshot across every warehouse." />

      <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile label="Total products" value={formatNumber(products.length)} icon={Package} />
        <StatTile
          label="Total inventory value"
          value={formatCurrency(valuation?.grand_total || 0, { compact: true })}
          icon={Wallet}
        />
        <StatTile label="Open reorder alerts" value={formatNumber(openAlerts.length)} icon={Bell} tone={openAlerts.length > 0 ? 'critical' : 'accent'} />
        <StatTile label="Warehouses" value={formatNumber(warehouses.length)} icon={Warehouse} />
      </div>

      <div className="mb-5 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Stock value by ABC band"
            subtitle="Where your inventory value concentrates"
            action={<ViewAllLink to="/analytics" />}
          />
          {abcLoading ? <div className="h-56 animate-pulse rounded-lg bg-page" /> : <AbcBandChart data={abcBands} />}
        </Card>

        <Card>
          <CardHeader
            title="Batch age distribution"
            subtitle={`${agingBuckets.total} batches currently in stock`}
            action={<ViewAllLink to="/analytics" />}
          />
          {agingLoading ? (
            <div className="h-8 animate-pulse rounded-lg bg-page" />
          ) : (
            <div className="flex h-full flex-col justify-center py-6">
              <AgingDistributionBar buckets={agingBuckets} />
            </div>
          )}
        </Card>
      </div>

      <Card padded={false}>
        <div className="p-5 pb-0">
          <CardHeader title="Recent activity" subtitle="Latest stock movements across all warehouses" action={<ViewAllLink to="/movements" />} />
        </div>
        {recentMovements.length === 0 ? (
          <EmptyState title="No movements recorded yet" />
        ) : (
          <ul className="divide-y divide-hairline">
            {recentMovements.slice(0, 6).map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-3 px-5 py-3">
                <div className="flex items-center gap-3">
                  <MovementTypeBadge type={m.movement_type} />
                  <div>
                    <p className="text-sm font-medium text-ink">{m.product_name}</p>
                    <p className="text-xs text-ink-muted">{m.sku}</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-sm font-medium tabular text-ink">{formatNumber(m.quantity)} units</p>
                  <p className="text-xs text-ink-muted">{formatDateTime(m.created_at)}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
