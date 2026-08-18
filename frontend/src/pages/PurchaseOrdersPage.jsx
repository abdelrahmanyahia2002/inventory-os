import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import clsx from 'clsx';
import { Plus, ClipboardList, Check, PackageCheck, XCircle } from 'lucide-react';
import {
  listPurchaseOrders, getPurchaseOrder, createPurchaseOrder,
  approvePurchaseOrder, cancelPurchaseOrder, receivePurchaseOrder,
} from '../api/purchaseOrders';
import { listProducts } from '../api/products';
import { listSuppliers } from '../api/suppliers';
import { listWarehouses } from '../api/warehouses';
import { useAuth } from '../hooks/useAuth';
import PageHeader from '../components/ui/PageHeader';
import Button from '../components/ui/Button';
import DataTable from '../components/ui/DataTable';
import Modal from '../components/ui/Modal';
import { Field, Input, Select } from '../components/ui/Field';
import { PurchaseOrderStatusBadge } from '../components/ui/Badge';
import LineItemsEditor from '../components/ui/LineItemsEditor';
import { formatCurrency, formatDate } from '../utils/format';

const TABS = [
  { key: '', label: 'All' },
  { key: 'draft', label: 'Draft' },
  { key: 'approved', label: 'Approved' },
  { key: 'received', label: 'Received' },
  { key: 'cancelled', label: 'Cancelled' },
];

const EMPTY_FORM = { supplier_id: '', warehouse_id: '', expected_date: '' };
const EMPTY_ITEMS = [{ product_id: '', quantity: '', price: '' }];

export default function PurchaseOrdersPage() {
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
    queryKey: ['purchase-orders', { status: tab }],
    queryFn: () => listPurchaseOrders(tab ? { status: tab } : {}),
  });
  const { data: products = [] } = useQuery({ queryKey: ['products'], queryFn: listProducts });
  const { data: suppliers = [] } = useQuery({ queryKey: ['suppliers'], queryFn: listSuppliers });
  const { data: warehouses = [] } = useQuery({ queryKey: ['warehouses'], queryFn: listWarehouses });

  const { data: detail, isLoading: detailLoading } = useQuery({
    queryKey: ['purchase-order', detailId],
    queryFn: () => getPurchaseOrder(detailId),
    enabled: detailId != null,
  });

  function invalidateAll() {
    queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
    queryClient.invalidateQueries({ queryKey: ['purchase-order'] });
    queryClient.invalidateQueries({ queryKey: ['stock'] });
    queryClient.invalidateQueries({ queryKey: ['products'] });
    queryClient.invalidateQueries({ queryKey: ['alerts'] });
    queryClient.invalidateQueries({ queryKey: ['movements'] });
  }

  const createMutation = useMutation({
    mutationFn: async () => {
      if (!form.supplier_id || !form.warehouse_id) throw new Error('Supplier and warehouse are required.');
      const cleanItems = items.filter((i) => i.product_id && i.quantity);
      if (cleanItems.length === 0) throw new Error('Add at least one line item.');
      return createPurchaseOrder({
        supplier_id: Number(form.supplier_id),
        warehouse_id: Number(form.warehouse_id),
        expected_date: form.expected_date || undefined,
        items: cleanItems.map((i) => ({
          product_id: Number(i.product_id),
          quantity: Number(i.quantity),
          unit_cost: Number(i.price) || 0,
        })),
      });
    },
    onSuccess: () => {
      toast.success('Purchase order created');
      invalidateAll();
      closeCreateModal();
    },
    onError: (err) => setFormError(err.message),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, action }) => {
      if (action === 'approve') return approvePurchaseOrder(id);
      if (action === 'cancel') return cancelPurchaseOrder(id);
      return receivePurchaseOrder(id);
    },
    onSuccess: (_, variables) => {
      const verb = { approve: 'approved', cancel: 'cancelled', receive: 'received' }[variables.action];
      toast.success(`Purchase order ${verb}`);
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

  function StatusActions({ po, size = 'sm' }) {
    if (!canWrite) return null;
    return (
      // Stops the click from bubbling to the row's onClick (which opens the
      // detail modal) — otherwise clicking "Approve" both fires the mutation
      // AND pops a modal on top of it.
      <div className="flex justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
        {po.status === 'draft' && (
          <Button size={size} variant="secondary" loading={isActing(po.id, 'approve')} onClick={() => statusMutation.mutate({ id: po.id, action: 'approve' })}>
            <Check size={13} /> Approve
          </Button>
        )}
        {po.status === 'approved' && (
          <Button size={size} variant="secondary" loading={isActing(po.id, 'receive')} onClick={() => statusMutation.mutate({ id: po.id, action: 'receive' })}>
            <PackageCheck size={13} /> Receive
          </Button>
        )}
        {(po.status === 'draft' || po.status === 'approved') && (
          <Button size={size} variant="ghost" loading={isActing(po.id, 'cancel')} onClick={() => statusMutation.mutate({ id: po.id, action: 'cancel' })}>
            <XCircle size={13} /> Cancel
          </Button>
        )}
      </div>
    );
  }

  const columns = [
    { key: 'id', header: 'PO #', cellClassName: 'whitespace-nowrap', render: (po) => <span className="font-medium text-ink">PO-{po.id}</span> },
    { key: 'supplier_name', header: 'Supplier' },
    { key: 'warehouse_name', header: 'Warehouse' },
    { key: 'item_count', header: 'Items', align: 'right', numeric: true },
    { key: 'total_value', header: 'Value', align: 'right', numeric: true, render: (po) => formatCurrency(po.total_value) },
    { key: 'expected_date', header: 'Expected', render: (po) => <span className="text-ink-muted">{formatDate(po.expected_date)}</span> },
    { key: 'status', header: 'Status', render: (po) => <PurchaseOrderStatusBadge status={po.status} /> },
    { key: 'actions', header: '', align: 'right', render: (po) => <StatusActions po={po} /> },
  ];

  return (
    <div>
      <PageHeader
        title="Purchase Orders"
        description="Order stock from suppliers — approve, then receive to book it into inventory."
        action={
          canWrite && (
            <Button onClick={openCreateModal}>
              <Plus size={16} /> New purchase order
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
        emptyIcon={ClipboardList}
        emptyTitle={tab ? `No ${tab} purchase orders` : 'No purchase orders yet'}
        emptyDescription={canWrite ? 'Create one to order stock from a supplier.' : undefined}
        keyField="id"
        onRowClick={(po) => setDetailId(po.id)}
      />

      {/* Create modal */}
      <Modal
        open={createOpen}
        onClose={closeCreateModal}
        title="New purchase order"
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={closeCreateModal}>Cancel</Button>
            <Button onClick={handleSubmit} loading={createMutation.isPending}>Create purchase order</Button>
          </>
        }
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Supplier" required>
              <Select value={form.supplier_id} onChange={(e) => setForm({ ...form, supplier_id: e.target.value })}>
                <option value="">Select a supplier…</option>
                {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </Select>
            </Field>
            <Field label="Destination warehouse" required>
              <Select value={form.warehouse_id} onChange={(e) => setForm({ ...form, warehouse_id: e.target.value })}>
                <option value="">Select a warehouse…</option>
                {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
              </Select>
            </Field>
          </div>
          <Field label="Expected date" hint="Optional">
            <Input type="date" value={form.expected_date} onChange={(e) => setForm({ ...form, expected_date: e.target.value })} />
          </Field>

          <Field label="Line items" required>
            <LineItemsEditor
              items={items}
              onChange={setItems}
              products={products}
              priceLabel="Unit cost"
              getDefaultPrice={(p) => p.cost_price}
            />
          </Field>

          {formError && <p className="text-sm text-critical">{formError}</p>}
        </form>
      </Modal>

      {/* Detail modal */}
      <Modal
        open={detailId != null}
        onClose={() => setDetailId(null)}
        title={detail ? `PO-${detail.id} — ${detail.supplier_name}` : 'Purchase order'}
        size="lg"
        footer={detail && <StatusActions po={detail} size="md" />}
      >
        {detailLoading && <p className="text-sm text-ink-muted">Loading…</p>}
        {detail && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              <div>
                <p className="text-xs text-ink-muted">Status</p>
                <div className="mt-1"><PurchaseOrderStatusBadge status={detail.status} /></div>
              </div>
              <div>
                <p className="text-xs text-ink-muted">Warehouse</p>
                <p className="mt-1 font-medium text-ink">{detail.warehouse_name}</p>
              </div>
              <div>
                <p className="text-xs text-ink-muted">Order date</p>
                <p className="mt-1 font-medium text-ink">{formatDate(detail.order_date)}</p>
              </div>
              <div>
                <p className="text-xs text-ink-muted">Expected</p>
                <p className="mt-1 font-medium text-ink">{formatDate(detail.expected_date)}</p>
              </div>
            </div>

            <div className="overflow-hidden rounded-lg border border-border">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-hairline bg-page">
                    <th className="px-3 py-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">Product</th>
                    <th className="px-3 py-2 text-right text-xs font-semibold uppercase tracking-wide text-ink-muted">Qty</th>
                    <th className="px-3 py-2 text-right text-xs font-semibold uppercase tracking-wide text-ink-muted">Unit cost</th>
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
                      <td className="px-3 py-2.5 text-right tabular">{formatCurrency(item.unit_cost)}</td>
                      <td className="px-3 py-2.5 text-right tabular font-medium text-ink">{formatCurrency(item.quantity * item.unit_cost)}</td>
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
