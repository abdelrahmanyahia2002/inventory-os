import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { PieChart, Clock, RefreshCw, Wallet } from 'lucide-react';
import { getAbcAnalysis, getStockAging, getTurnover, getValuation } from '../api/analytics';
import { aggregateAbcByBand, aggregateAgingBuckets } from '../utils/analytics';
import { SEQUENTIAL } from '../utils/chartColors';
import PageHeader from '../components/ui/PageHeader';
import { Card, CardHeader } from '../components/ui/Card';
import DataTable from '../components/ui/DataTable';
import StatTile from '../components/ui/StatTile';
import { Select } from '../components/ui/Field';
import { AgingBadge, BandBadge } from '../components/ui/Badge';
import AbcBandChart from '../components/charts/AbcBandChart';
import ValuationBarChart from '../components/charts/ValuationBarChart';
import AgingDistributionBar from '../components/charts/AgingDistributionBar';
import { formatCurrency, formatNumber, formatDate, formatRelativeDays } from '../utils/format';

const TABS = [
  { key: 'abc', label: 'ABC analysis', icon: PieChart },
  { key: 'aging', label: 'Stock aging', icon: Clock },
  { key: 'turnover', label: 'Turnover', icon: RefreshCw },
  { key: 'valuation', label: 'Valuation', icon: Wallet },
];

function TurnoverBar({ ratio, max }) {
  const pct = max > 0 ? Math.min(100, (ratio / max) * 100) : 0;
  return (
    <div className="flex items-center gap-2">
      <div className="h-2 w-24 overflow-hidden rounded-full bg-page">
        <div className="h-full rounded-full" style={{ width: `${pct}%`, background: SEQUENTIAL[450] }} />
      </div>
      <span className="tabular font-medium text-ink">{ratio.toFixed(2)}×</span>
    </div>
  );
}

export default function AnalyticsPage() {
  const [tab, setTab] = useState('abc');
  const [turnoverDays, setTurnoverDays] = useState(90);

  const abcQuery = useQuery({ queryKey: ['analytics', 'abc'], queryFn: getAbcAnalysis, enabled: tab === 'abc' });
  const agingQuery = useQuery({ queryKey: ['analytics', 'aging'], queryFn: getStockAging, enabled: tab === 'aging' });
  const turnoverQuery = useQuery({
    queryKey: ['analytics', 'turnover', turnoverDays],
    queryFn: () => getTurnover(turnoverDays),
    enabled: tab === 'turnover',
  });
  const valuationQuery = useQuery({ queryKey: ['analytics', 'valuation'], queryFn: getValuation, enabled: tab === 'valuation' });

  const abcBands = useMemo(() => aggregateAbcByBand(abcQuery.data || []), [abcQuery.data]);
  const agingBuckets = useMemo(() => aggregateAgingBuckets(agingQuery.data || []), [agingQuery.data]);
  const maxTurnoverRatio = useMemo(
    () => Math.max(1, ...(turnoverQuery.data || []).map((r) => r.turnover_ratio)),
    [turnoverQuery.data]
  );
  const topValuationLines = useMemo(() => {
    const lines = valuationQuery.data?.lines || [];
    return [...lines]
      .sort((a, b) => Number(b.total_value) - Number(a.total_value))
      .slice(0, 8)
      .map((l) => ({ ...l, label: `${l.sku} · ${l.warehouse_name}` }));
  }, [valuationQuery.data]);

  return (
    <div>
      <PageHeader title="Analytics" description="ABC classification, aging, turnover, and live inventory valuation." />

      <div className="mb-5 flex gap-1 overflow-x-auto rounded-xl border border-border bg-surface p-1">
        {TABS.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={clsx(
              'flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors',
              tab === key ? 'bg-accent text-accent-ink' : 'text-ink-secondary hover:bg-page'
            )}
          >
            <Icon size={14} /> {label}
          </button>
        ))}
      </div>

      {tab === 'abc' && (
        <div className="space-y-4">
          <Card>
            <CardHeader
              title="Stock value by ABC band"
              subtitle="Band A = top ~80% of value, B = next ~15%, C = the rest — classic Pareto cut."
            />
            {abcQuery.isLoading ? (
              <div className="h-60 animate-pulse rounded-lg bg-page" />
            ) : (
              <AbcBandChart data={abcBands} />
            )}
          </Card>
          <DataTable
            isLoading={abcQuery.isLoading}
            rows={abcQuery.data || []}
            keyField="id"
            columns={[
              { key: 'sku', header: 'SKU', render: (r) => <span className="font-medium text-ink">{r.sku}</span> },
              { key: 'name', header: 'Product' },
              { key: 'total_qty', header: 'Qty on hand', align: 'right', numeric: true, render: (r) => formatNumber(r.total_qty) },
              { key: 'stock_value', header: 'Stock value', align: 'right', numeric: true, render: (r) => formatCurrency(r.stock_value) },
              { key: 'cumulative_pct', header: 'Cumulative %', align: 'right', numeric: true, render: (r) => `${r.cumulative_pct}%` },
              { key: 'band', header: 'Band', render: (r) => <BandBadge band={r.band} /> },
            ]}
          />
        </div>
      )}

      {tab === 'aging' && (
        <div className="space-y-4">
          <Card>
            <CardHeader title="Batch age distribution" subtitle={`${agingBuckets.total} batches currently in stock`} />
            <AgingDistributionBar buckets={agingBuckets} />
          </Card>
          <DataTable
            isLoading={agingQuery.isLoading}
            rows={agingQuery.data || []}
            keyField="batch_id"
            columns={[
              { key: 'sku', header: 'SKU', render: (r) => <span className="font-medium text-ink">{r.sku}</span> },
              { key: 'name', header: 'Product' },
              { key: 'warehouse_name', header: 'Warehouse' },
              { key: 'quantity_remaining', header: 'Qty', align: 'right', numeric: true, render: (r) => formatNumber(r.quantity_remaining) },
              { key: 'received_date', header: 'Received', render: (r) => formatDate(r.received_date) },
              { key: 'age_days', header: 'Age', align: 'right', numeric: true, render: (r) => formatRelativeDays(r.age_days) },
              { key: 'expiry_date', header: 'Expires', render: (r) => formatDate(r.expiry_date) },
              { key: 'aging_bucket', header: 'Bucket', render: (r) => <AgingBadge bucket={r.aging_bucket} /> },
            ]}
          />
        </div>
      )}

      {tab === 'turnover' && (
        <div className="space-y-4">
          <Card className="flex flex-wrap items-center justify-between gap-3" padded>
            <CardHeader
              className="mb-0"
              title="Inventory turnover"
              subtitle="Units issued ÷ average stock on hand, over the selected window."
            />
            <Select value={turnoverDays} onChange={(e) => setTurnoverDays(Number(e.target.value))} className="w-40">
              <option value={30}>Last 30 days</option>
              <option value={90}>Last 90 days</option>
              <option value={180}>Last 180 days</option>
              <option value={365}>Last 365 days</option>
            </Select>
          </Card>
          <DataTable
            isLoading={turnoverQuery.isLoading}
            rows={[...(turnoverQuery.data || [])].sort((a, b) => b.turnover_ratio - a.turnover_ratio)}
            keyField="id"
            columns={[
              { key: 'sku', header: 'SKU', render: (r) => <span className="font-medium text-ink">{r.sku}</span> },
              { key: 'name', header: 'Product' },
              { key: 'units_issued', header: 'Units issued', align: 'right', numeric: true, render: (r) => formatNumber(r.units_issued) },
              { key: 'avg_stock', header: 'Avg stock', align: 'right', numeric: true, render: (r) => formatNumber(r.avg_stock) },
              {
                key: 'turnover_ratio',
                header: 'Turnover ratio',
                align: 'right',
                render: (r) => <div className="flex justify-end"><TurnoverBar ratio={r.turnover_ratio} max={maxTurnoverRatio} /></div>,
              },
            ]}
          />
        </div>
      )}

      {tab === 'valuation' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <StatTile
              label="Total inventory value"
              value={formatCurrency(valuationQuery.data?.grand_total || 0)}
              icon={Wallet}
              hint="Sum of remaining batch cost layers (FIFO)"
            />
            <StatTile label="Valued stock lines" value={formatNumber(valuationQuery.data?.lines?.length || 0)} icon={PieChart} />
            <StatTile
              label="Avg. value per line"
              value={formatCurrency(
                (valuationQuery.data?.lines?.length || 0) > 0
                  ? (valuationQuery.data.grand_total / valuationQuery.data.lines.length)
                  : 0
              )}
              icon={RefreshCw}
            />
          </div>
          <Card>
            <CardHeader title="Top stock value by product & warehouse" subtitle="Highest 8 lines" />
            {valuationQuery.isLoading ? (
              <div className="h-48 animate-pulse rounded-lg bg-page" />
            ) : (
              <ValuationBarChart data={topValuationLines} />
            )}
          </Card>
          <DataTable
            isLoading={valuationQuery.isLoading}
            rows={valuationQuery.data?.lines || []}
            keyField={(r) => `${r.sku}-${r.warehouse_name}`}
            columns={[
              { key: 'sku', header: 'SKU', render: (r) => <span className="font-medium text-ink">{r.sku}</span> },
              { key: 'name', header: 'Product' },
              { key: 'warehouse_name', header: 'Warehouse' },
              { key: 'quantity', header: 'Qty', align: 'right', numeric: true, render: (r) => formatNumber(r.quantity) },
              { key: 'total_value', header: 'Value', align: 'right', numeric: true, render: (r) => formatCurrency(r.total_value) },
            ]}
          />
        </div>
      )}
    </div>
  );
}
