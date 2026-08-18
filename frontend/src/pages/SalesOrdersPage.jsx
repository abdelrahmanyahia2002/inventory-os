import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import clsx from 'clsx';
import { Plus, Receipt, Check, Truck, XCircle } from 'lucide-react';
import {
  listSalesOrders, getSalesOrder, createSalesOrder,
  confirmSalesOrder, cancelSalesOrder, fulfillSalesOrder,
} from '../api/salesOrders';
import { listProducts } from '../api/products';
import { listWarehouses } from '../api/warehouses';
import { useAuth } from '../hooks/useAuth';
import PageHeader from '../components/ui/PageHeader';
import Button from '../components/ui/Button';
import DataTable from '../components/ui/DataTable';
import Modal from '../components/ui/Modal';
import { Field, Input, Select } from '../components/ui/Field';
import { SalesOrderStatusBadge } from '../components/ui/Badge';
import LineItemsEditor from '../components/ui/LineItemsEditor';
import { formatCurrency, formatDate } from '../utils/format';

const TABS = [
  { key: '', label: 'All' },
  { key: 'draft', label: 'Draft' },
  { key: 'confirmed', label: 'Confirmed' },
  { key: 'fulfilled', label: 'Fulfilled' },
  { key: 'cancelled', label: 'Cancelled' },
];

const EMPTY_FORM = { customer_name: '', warehouse_id: '' };
const EMPTY_ITEMS = [{ product_id: '', quantity: '', price: '' }];

export default function SalesOrdersPage() {
  const { hasRole } = useAuth();
  const canWrite = hasRole('admin', 'warehouse_staff');
  const queryClient = useQueryClient();

  const [tab, setTab] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [items, setItems] = useState(EMPTY_ITEMS);
  const [formError, setFormError] = useState('');
  const [detailId, setDetailId] = useState(null);

  const { data: orders = [], isLoading, isFetching } = useQuery({
    queryKey: ['sales-orders', { status: tab }],
    queryFn: () => listSalesOrders(tab ? { status: tab } : {}),
  });
  const { data: products = [] } = useQuery({ queryKey: ['products'], queryFn: listProducts });
  const { data: warehouses = [] } = useQuery({ queryKey: ['warehouses'], queryFn: listWarehouses });

  const { data: detail, isLoading: detailLoading } = useQuery({
    queryKey: ['sales-order', detailId],
    queryFn: () => getSalesOrder(detailId),
    enabled: detailId != null,
  });

  function invalidateAll() {
    queryClient.invalidateQueries({ queryKey: ['sales-orders'] });
    queryClient.invalidateQueries({ queryKey: ['sales-order'] });
    queryClient.invalidateQueries({ queryKey: ['stock'] });
    queryClient.invalidateQueries({ queryKey: ['products'] });
    queryClient.invalidateQueries({ queryKey: ['alerts'] });
    queryClient.invalidateQueries({ queryKey: ['movements'] });
  }

  const createMutation = useMutation({
    mutationFn: async () => {
      if (!form.customer_name.trim() || !form.warehouse_id) throw new Error('Customer name and warehouse are required.');
      const cleanItems = items.filter((i) => i.product_id && i.quantity);
      if (cleanItems.length === 0) throw new Error('Add at least one line item.');
      return createSalesOrder({
        customer_name: form.customer_name.trim(),
        warehouse_id: Number(form.warehouse_id),
        items: cleanItems.map((i) => ({
          product_id: Number(i.product_id),
          quantity: Number(i.quantity),
          unit_price: Number(i.price) || 0,
        })),
      });
    },
    onSuccess: () => {
      toast.success('Sales order created');
      invalidateAll();
      closeCreateModal();
    },
    onError: (err) => setFormError(err.message),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, action }) => {
      if (action === 'confirm') return confirmSalesOrder(id);
      if (action === 'cancel') return cancelSalesOrder(id);
      return fulfillSalesOrder(id);
    },
    onSuccess: (_, variables) => {
      const verb = { confirm: 'confirmed', cancel: 'cancelled', fulfill: 'fulfilled' }[variables.action];
      toast.success(`Sales order ${verb}`);
      invalidateAll();
    },
    onError: (err) => toast.error(err.message),
  });

  function openCreateModal() {
    setForm(EMPTY_FORM);
    setItems(EMPTY_ITEMS);
    setFormError('');
    setCreateOpen(true);
  }
  function closeCreateModal() {
    setCreateOpen(false);
  }
  function handleSubmit(e) {
    e.preventDefault();
    setFormError('');
    createMutation.mutate();
  }

  function isActing(id, action) {
    return statusMutation.isPending && statusMutation.variables?.id === id && statusMutation.variables?.action === action;
  }

  function StatusActions({ so, size = 'sm' }) {
    if (!canWrite) return null;
    return (
      // Stops the click from bubbling to the row's onClick (which opens the
      // detail modal) — otherwise clicking "Confirm" both fires the mutation
      // AND pops a modal on top of it.
      <div className="flex justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
        {so.status === 'draft' && (
          <Button size={size} variant="secondary" loading={isActing(so.id, 'confirm')} onClick={() => statusMutation.mutate({ id: so.id, action: 'confirm' })}>
            <Check size={13} /> Confirm
          </Button>
        )}
        {so.status === 'confirmed' && (
          <Button size={size} variant="secondary" loading={isActing(so.id, 'fulfill')} onClick={() => statusMutation.mutate({ id: so.id, action: 'fulfill' })}>
            <Truck size={13} /> Fulfill
          </Button>
        )}
        {(so.status === 'draft' || so.status === 'confirmed') && (
          <Button size={size} variant="ghost" loading={isActing(so.id, 'cancel')} onClick={() => statusMutation.mutate({ id: so.id, action: 'cancel' })}>
            <XCircle size={13} /> Cancel
          </Button>
        )}
      </div>
    );
  }

  const columns = [
    { key: 'id', header: 'SO #', cellClassName: 'whitespace-nowrap', render: (so) => <span className="font-medium text-ink">SO-{so.id}</span> },
    { key: 'customer_name', header: 'Customer' },
    { key: 'warehouse_name', header: 'Warehouse' },
    { key: 'item_count', header: 'Items', align: 'right', numeric: true },
    { key: 'total_value', header: 'Value', align: 'right', numeric: true, render: (so) => formatCurrency(so.total_value) },
    { key: 'order_date', header: 'Ordered', render: (so) => <span className="text-ink-muted">{formatDate(so.order_date)}</span> },
    { key: 'status', header: 'Status', render: (so) => <SalesOrderStatusBadge status={so.status} /> },
    { key: 'actions', header: '', align: 'right', render: (so) => <StatusActions so={so} /> },
  ];

  return (
    <div>
      <PageHeader
        title="Sales Orders"
        description="Sell stock to customers — confirm, then fulfill to ship it FIFO from inventory."
        action={
          canWrite && (
            <Button onClick={openCreateModal}>
              <Plus size={16} /> New sales order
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
        rows={orders}
        isLoading={isLoading}
        isRefreshing={isFetching && !isLoading}
        emptyIcon={Receipt}
        emptyTitle={tab ? `No ${tab} sales orders` : 'No sales orders yet'}
        emptyDescription={canWrite ? 'Create one to sell stock to a customer.' : undefined}
        keyField="id"
        onRowClick={(so) => setDetailId(so.id)}
      />

      {/* Create modal */}
      <Modal
        open={createOpen}
        onClose={closeCreateModal}
        title="New sales order"
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={closeCreateModal}>Cancel</Button>
            <Button onClick={handleSubmit} loading={createMutation.isPending}>Create sales order</Button>
          </>
        }
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Customer name" required>
              <Input value={form.customer_name} onChange={(e) => setForm({ ...form, customer_name: e.target.value })} placeholder="Acme Retail Co." />
            </Field>
            <Field label="Fulfill from warehouse" required>
              <Select value={form.warehouse_id} onChange={(e) => setForm({ ...form, warehouse_id: e.target.value })}>
                <option value="">Select a warehouse…</option>
                {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
              </Select>
            </Field>
          </div>

          <Field label="Line items" required>
            <LineItemsEditor
              items={items}
              onChange={setItems}
              products={products}
              priceLabel="Unit price"
              getDefaultPrice={(p) => p.sale_price}
            />
          </Field>

          {formError && <p className="text-sm text-critical">{formError}</p>}
        </form>
      </Modal>

      {/* Detail modal */}
      <Modal
        open={detailId != null}
        onClose={() => setDetailId(null)}
        title={detail ? `SO-${detail.id} — ${detail.customer_name}` : 'Sales order'}
        size="lg"
        footer={detail && <StatusActions so={detail} size="md" />}
      >
        {detailLoading && <p className="text-sm text-ink-muted">Loading…</p>}
        {detail && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
              <div>
                <p className="text-xs text-ink-muted">Status</p>
                <div className="mt-1"><SalesOrderStatusBadge status={detail.status} /></div>
              </div>
              <div>
                <p className="text-xs text-ink-muted">Warehouse</p>
                <p className="mt-1 font-medium text-ink">{detail.warehouse_name}</p>
              </div>
              <div>
                <p className="text-xs text-ink-muted">Order date</p>
                <p className="mt-1 font-medium text-ink">{formatDate(detail.order_date)}</p>
              </div>
            </div>

            <div className="overflow-hidden rounded-lg border border-border">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-hairline bg-page">
                    <th className="px-3 py-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">Product</th>
                    <th className="px-3 py-2 text-right text-xs font-semibold uppercase tracking-wide text-ink-muted">Qty</th>
                    <th className="px-3 py-2 text-right text-xs font-semibold uppercase tracking-wide text-ink-muted">Unit price</th>
                    <th className="px-3 py-2 text-right text-xs font-semibold uppercase tracking-wide text-ink-muted">Line total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {detail.items.map((item) => (
                    <tr key={item.id}>
                      <td className="px-3 py-2.5">
                        <p className="font-medium text-ink">{item.product_name}</p>
                        <p className="text-xs text-ink-muted">{item.sku}</p>
                      </td>
                      <td className="px-3 py-2.5 text-right tabular">{item.quantity}</td>
                      <td className="px-3 py-2.5 text-right tabular">{formatCurrency(item.unit_price)}</td>
                      <td className="px-3 py-2.5 text-right tabular font-medium text-ink">{formatCurrency(item.quantity * item.unit_price)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
