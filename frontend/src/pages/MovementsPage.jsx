import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Plus, ArrowLeftRight, ArrowDownToLine, ArrowUpFromLine, ArrowRightLeft, X } from 'lucide-react';
import clsx from 'clsx';
import { listMovements, receiveStock, issueStock, transferStock } from '../api/movements';
import { listProducts } from '../api/products';
import { listWarehouses } from '../api/warehouses';
import { listStock } from '../api/stock';
import { useAuth } from '../hooks/useAuth';
import PageHeader from '../components/ui/PageHeader';
import { Card } from '../components/ui/Card';
import Button from '../components/ui/Button';
import DataTable from '../components/ui/DataTable';
import Modal from '../components/ui/Modal';
import { Field, Input, Select } from '../components/ui/Field';
import { MovementTypeBadge } from '../components/ui/Badge';
import { formatNumber, formatDateTime } from '../utils/format';

const MOVEMENT_TYPES = [
  { value: '', label: 'All types' },
  { value: 'receipt', label: 'Receipt' },
  { value: 'issue', label: 'Issue' },
  { value: 'transfer', label: 'Transfer' },
  { value: 'return', label: 'Return' },
  { value: 'adjustment', label: 'Adjustment' },
];

const TABS = [
  { key: 'receipt', label: 'Goods receipt', icon: ArrowDownToLine },
  { key: 'issue', label: 'Goods issue', icon: ArrowUpFromLine },
  { key: 'transfer', label: 'Transfer', icon: ArrowRightLeft },
];

const EMPTY_MOVEMENT_FORM = {
  product_id: '', warehouse_id: '', from_warehouse_id: '', to_warehouse_id: '',
  quantity: '', unit_cost: '', batch_number: '', expiry_date: '', reference_doc: '',
};

export default function MovementsPage() {
  const { hasRole } = useAuth();
  const canWrite = hasRole('admin', 'warehouse_staff');
  const queryClient = useQueryClient();

  const [filters, setFilters] = useState({ product_id: '', warehouse_id: '', movement_type: '' });
  const [modalOpen, setModalOpen] = useState(false);
  const [activeType, setActiveType] = useState('receipt');
  const [form, setForm] = useState(EMPTY_MOVEMENT_FORM);
  const [formError, setFormError] = useState('');

  const { data: products = [] } = useQuery({ queryKey: ['products'], queryFn: listProducts });
  const { data: warehouses = [] } = useQuery({ queryKey: ['warehouses'], queryFn: listWarehouses });

  const activeFilters = useMemo(
    () => Object.fromEntries(Object.entries(filters).filter(([, v]) => v)),
    [filters]
  );

  const { data: movements = [], isLoading, isFetching } = useQuery({
    queryKey: ['movements', activeFilters],
    queryFn: () => listMovements(activeFilters),
  });

  // Live "available" preview for the issue/transfer forms.
  const previewWarehouseId = activeType === 'transfer' ? form.from_warehouse_id : form.warehouse_id;
  const { data: previewStock = [] } = useQuery({
    queryKey: ['stock-preview', form.product_id, previewWarehouseId],
    queryFn: () => listStock({ product_id: form.product_id, warehouse_id: previewWarehouseId }),
    enabled: !!form.product_id && !!previewWarehouseId && activeType !== 'receipt',
  });
  const availableQty = previewStock[0]?.quantity ?? null;

  function invalidateAfterMovement() {
    queryClient.invalidateQueries({ queryKey: ['movements'] });
    queryClient.invalidateQueries({ queryKey: ['stock'] });
    queryClient.invalidateQueries({ queryKey: ['stock-preview'] });
    queryClient.invalidateQueries({ queryKey: ['products'] });
    queryClient.invalidateQueries({ queryKey: ['alerts'] });
    queryClient.invalidateQueries({ queryKey: ['warehouses'] });
  }

  const mutation = useMutation({
    mutationFn: async () => {
      const quantity = Number(form.quantity);
      if (!quantity || quantity <= 0) throw new Error('Quantity must be greater than zero.');

      if (activeType === 'receipt') {
        if (!form.product_id || !form.warehouse_id) throw new Error('Product and warehouse are required.');
        return receiveStock({
          product_id: Number(form.product_id),
          warehouse_id: Number(form.warehouse_id),
          quantity,
          unit_cost: Number(form.unit_cost) || 0,
          batch_number: form.batch_number || undefined,
          expiry_date: form.expiry_date || undefined,
          reference_doc: form.reference_doc || undefined,
        });
      }
      if (activeType === 'issue') {
        if (!form.product_id || !form.warehouse_id) throw new Error('Product and warehouse are required.');
        return issueStock({
          product_id: Number(form.product_id),
          warehouse_id: Number(form.warehouse_id),
          quantity,
          reference_doc: form.reference_doc || undefined,
        });
      }
      if (!form.product_id || !form.from_warehouse_id || !form.to_warehouse_id) {
        throw new Error('Product, source, and destination warehouses are required.');
      }
      if (form.from_warehouse_id === form.to_warehouse_id) {
        throw new Error('Source and destination warehouses must be different.');
      }
      return transferStock({
        product_id: Number(form.product_id),
        from_warehouse_id: Number(form.from_warehouse_id),
        to_warehouse_id: Number(form.to_warehouse_id),
        quantity,
        reference_doc: form.reference_doc || undefined,
      });
    },
    onSuccess: () => {
      const verb = activeType === 'receipt' ? 'received' : activeType === 'issue' ? 'issued' : 'transferred';
      toast.success(`Stock ${verb} successfully`);
      invalidateAfterMovement();
      closeModal();
    },
    onError: (err) => setFormError(err.message),
  });

  function openModal(type) {
    setActiveType(type);
    setForm(EMPTY_MOVEMENT_FORM);
    setFormError('');
    setModalOpen(true);
  }
  function closeModal() {
    setModalOpen(false);
    setForm(EMPTY_MOVEMENT_FORM);
    setFormError('');
  }
  function handleSubmit(e) {
    e.preventDefault();
    setFormError('');
    mutation.mutate();
  }

  const columns = [
    { key: 'movement_type', header: 'Type', render: (m) => <MovementTypeBadge type={m.movement_type} /> },
    {
      key: 'product_name',
      header: 'Product',
      render: (m) => (
        <div>
          <p className="font-medium text-ink">{m.product_name}</p>
          <p className="text-xs text-ink-muted">{m.sku}</p>
        </div>
      ),
    },
    {
      key: 'route',
      header: 'Route',
      render: (m) => (
        <span className="text-ink-secondary">
          {m.warehouse_from_name || <span className="text-ink-muted">—</span>}
          {m.movement_type === 'transfer' && (
            <ArrowLeftRight size={12} className="mx-1.5 inline text-ink-muted" />
          )}
          {m.movement_type !== 'transfer' && m.warehouse_to_name && ' → '}
          {m.warehouse_to_name || (m.movement_type !== 'transfer' ? '' : <span className="text-ink-muted">—</span>)}
        </span>
      ),
    },
    { key: 'quantity', header: 'Qty', align: 'right', numeric: true, render: (m) => formatNumber(m.quantity) },
    { key: 'reference_doc', header: 'Reference', render: (m) => m.reference_doc || <span className="text-ink-muted">—</span> },
    { key: 'performed_by_name', header: 'By', render: (m) => m.performed_by_name || <span className="text-ink-muted">System</span> },
    { key: 'created_at', header: 'When', render: (m) => <span className="text-ink-muted">{formatDateTime(m.created_at)}</span> },
  ];

  return (
    <div>
      <PageHeader
        title="Movements"
        description="Every receipt, issue, and transfer — the audit trail behind current stock."
        action={
          canWrite && (
            <Button onClick={() => openModal('receipt')}>
              <Plus size={16} /> New movement
            </Button>
          )
        }
      />

      <Card className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3" padded>
        <Field label="Product">
          <Select value={filters.product_id} onChange={(e) => setFilters({ ...filters, product_id: e.target.value })}>
            <option value="">All products</option>
            {products.map((p) => <option key={p.id} value={p.id}>{p.sku} — {p.name}</option>)}
          </Select>
        </Field>
        <Field label="Warehouse">
          <Select value={filters.warehouse_id} onChange={(e) => setFilters({ ...filters, warehouse_id: e.target.value })}>
            <option value="">All warehouses</option>
            {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
          </Select>
        </Field>
        <Field label="Type">
          <Select value={filters.movement_type} onChange={(e) => setFilters({ ...filters, movement_type: e.target.value })}>
            {MOVEMENT_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </Select>
        </Field>
      </Card>

      <DataTable
        columns={columns}
        rows={movements}
        isLoading={isLoading}
        isRefreshing={isFetching && !isLoading}
        emptyIcon={ArrowLeftRight}
        emptyTitle="No movements match these filters"
        keyField="id"
      />

      <Modal
        open={modalOpen}
        onClose={closeModal}
        title="New stock movement"
        footer={
          <>
            <Button variant="secondary" onClick={closeModal}>Cancel</Button>
            <Button onClick={handleSubmit} loading={mutation.isPending}>
              {activeType === 'receipt' && 'Receive stock'}
              {activeType === 'issue' && 'Issue stock'}
              {activeType === 'transfer' && 'Transfer stock'}
            </Button>
          </>
        }
      >
        <div className="mb-4 flex gap-1 rounded-lg bg-page p-1">
          {TABS.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              onClick={() => { setActiveType(key); setFormError(''); }}
              className={clsx(
                'flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition-colors',
                activeType === key ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted hover:text-ink-secondary'
              )}
            >
              <Icon size={14} /> {label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <Field label="Product" required>
            <Select value={form.product_id} onChange={(e) => setForm({ ...form, product_id: e.target.value })}>
              <option value="">Select a product…</option>
              {products.map((p) => <option key={p.id} value={p.id}>{p.sku} — {p.name}</option>)}
            </Select>
          </Field>

          {activeType !== 'transfer' ? (
            <Field label="Warehouse" required>
              <Select value={form.warehouse_id} onChange={(e) => setForm({ ...form, warehouse_id: e.target.value })}>
                <option value="">Select a warehouse…</option>
                {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
              </Select>
            </Field>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <Field label="From warehouse" required>
                <Select value={form.from_warehouse_id} onChange={(e) => setForm({ ...form, from_warehouse_id: e.target.value })}>
                  <option value="">Source…</option>
                  {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                </Select>
              </Field>
              <Field label="To warehouse" required>
                <Select value={form.to_warehouse_id} onChange={(e) => setForm({ ...form, to_warehouse_id: e.target.value })}>
                  <option value="">Destination…</option>
                  {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                </Select>
              </Field>
            </div>
          )}

          {activeType !== 'receipt' && form.product_id && previewWarehouseId && (
            <p className="text-xs text-ink-muted">
              Available now: <span className="font-medium text-ink">{formatNumber(availableQty ?? 0)}</span>
            </p>
          )}

          <div className="grid grid-cols-2 gap-3">
            <Field label="Quantity" required>
              <Input type="number" min="1" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} />
            </Field>
            {activeType === 'receipt' && (
              <Field label="Unit cost" required>
                <Input type="number" min="0" step="0.01" value={form.unit_cost} onChange={(e) => setForm({ ...form, unit_cost: e.target.value })} />
              </Field>
            )}
          </div>

          {activeType === 'receipt' && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Batch number" hint="Auto-generated if left blank">
                <Input value={form.batch_number} onChange={(e) => setForm({ ...form, batch_number: e.target.value })} placeholder="B00123" />
              </Field>
              <Field label="Expiry date" hint="Optional">
                <Input type="date" value={form.expiry_date} onChange={(e) => setForm({ ...form, expiry_date: e.target.value })} />
              </Field>
            </div>
          )}

          <Field label="Reference document" hint="PO / SO number, optional">
            <Input value={form.reference_doc} onChange={(e) => setForm({ ...form, reference_doc: e.target.value })} placeholder="PO-2026-0142" />
          </Field>

          {formError && (
            <div className="flex items-center gap-2 rounded-lg bg-critical-soft px-3 py-2 text-sm text-ink">
              <X size={15} className="shrink-0 text-critical" />
              {formError}
            </div>
          )}
        </form>
      </Modal>
    </div>
  );
}
