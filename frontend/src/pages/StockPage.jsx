import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { Warehouse as WarehouseIcon, Search, Boxes, PackageX, TriangleAlert } from 'lucide-react';
import { listStock } from '../api/stock';
import { listWarehouses } from '../api/warehouses';
import PageHeader from '../components/ui/PageHeader';
import { Card } from '../components/ui/Card';
import DataTable from '../components/ui/DataTable';
import StatTile from '../components/ui/StatTile';
import { Input } from '../components/ui/Field';
import { StockLevelBadge } from '../components/ui/Badge';
import { formatNumber, formatDateTime } from '../utils/format';

export default function StockPage() {
  const [warehouseId, setWarehouseId] = useState('all');
  const [search, setSearch] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);

  const { data: warehouses = [] } = useQuery({ queryKey: ['warehouses'], queryFn: listWarehouses });

  const { data: stock = [], isLoading, isFetching } = useQuery({
    queryKey: ['stock', { warehouseId, lowStockOnly }],
    queryFn: () =>
      listStock({
        ...(warehouseId !== 'all' ? { warehouse_id: warehouseId } : {}),
        ...(lowStockOnly ? { low_stock: 'true' } : {}),
      }),
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return stock;
    return stock.filter(
      (row) => row.product_name.toLowerCase().includes(q) || row.sku.toLowerCase().includes(q)
    );
  }, [stock, search]);

  const stats = useMemo(() => {
    const totalUnits = stock.reduce((sum, r) => sum + Number(r.quantity), 0);
    const lowCount = stock.filter((r) => Number(r.quantity) > 0 && Number(r.quantity) <= Number(r.min_stock)).length;
    const outCount = stock.filter((r) => Number(r.quantity) <= 0).length;
    return { skuCount: stock.length, totalUnits, lowCount, outCount };
  }, [stock]);

  const columns = [
    { key: 'sku', header: 'SKU', render: (r) => <span className="font-medium text-ink">{r.sku}</span> },
    {
      key: 'product_name',
      header: 'Product',
      render: (r) => (
        <div>
          <p className="font-medium text-ink">{r.product_name}</p>
          <p className="text-xs text-ink-muted">{r.category || 'Uncategorized'}</p>
        </div>
      ),
    },
    ...(warehouseId === 'all' ? [{ key: 'warehouse_name', header: 'Warehouse' }] : []),
    {
      key: 'quantity',
      header: 'On hand',
      align: 'right',
      numeric: true,
      render: (r) => (
        <span className="font-medium text-ink">
          {formatNumber(r.quantity)} <span className="font-normal text-ink-muted">{r.unit_of_measure}</span>
        </span>
      ),
    },
    {
      key: 'range',
      header: 'Min / Max',
      align: 'right',
      numeric: true,
      render: (r) => <span className="text-ink-muted">{formatNumber(r.min_stock)} / {formatNumber(r.max_stock)}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => <StockLevelBadge quantity={r.quantity} minStock={r.min_stock} /> || <span className="text-ink-muted">Healthy</span>,
    },
    { key: 'updated_at', header: 'Last updated', render: (r) => <span className="text-ink-muted">{formatDateTime(r.updated_at)}</span> },
  ];

  return (
    <div>
      <PageHeader title="Stock by Warehouse" description="Live stock levels sourced from batch cost layers." />

      <div className="mb-4 flex flex-wrap gap-1 rounded-xl border border-border bg-surface p-1">
        <button
          type="button"
          onClick={() => setWarehouseId('all')}
          className={clsx(
            'flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
            warehouseId === 'all' ? 'bg-accent text-accent-ink' : 'text-ink-secondary hover:bg-page'
          )}
        >
          <Boxes size={14} /> All warehouses
        </button>
        {warehouses.map((w) => (
          <button
            key={w.id}
            type="button"
            onClick={() => setWarehouseId(String(w.id))}
            className={clsx(
              'flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
              warehouseId === String(w.id) ? 'bg-accent text-accent-ink' : 'text-ink-secondary hover:bg-page'
            )}
          >
            <WarehouseIcon size={14} /> {w.name}
          </button>
        ))}
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label="SKUs in view" value={formatNumber(stats.skuCount)} icon={Boxes} />
        <StatTile label="Total units on hand" value={formatNumber(stats.totalUnits)} icon={WarehouseIcon} />
        <StatTile label="Low stock lines" value={formatNumber(stats.lowCount)} icon={TriangleAlert} tone="warning" />
        <StatTile label="Out of stock lines" value={formatNumber(stats.outCount)} icon={PackageX} tone="critical" />
      </div>

      <Card className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center" padded>
        <div className="relative flex-1">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
          <Input
            placeholder="Search by product or SKU…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-8"
          />
        </div>
        <label className="flex items-center gap-2 text-sm text-ink-secondary">
          <input
            type="checkbox"
            checked={lowStockOnly}
            onChange={(e) => setLowStockOnly(e.target.checked)}
            className="h-4 w-4 rounded border-border text-accent focus:ring-accent/40"
          />
          Low stock only
        </label>
      </Card>

      <DataTable
        columns={columns}
        rows={filtered}
        isLoading={isLoading}
        isRefreshing={isFetching && !isLoading}
        emptyIcon={WarehouseIcon}
        emptyTitle="No stock lines match"
        emptyDescription="Try a different warehouse or clear the filters."
        keyField={(r) => r.id}
      />
    </div>
  );
}
