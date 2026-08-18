import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Plus, Pencil, Trash2, Search, Package } from 'lucide-react';
import { listProducts, createProduct, updateProduct, deleteProduct } from '../api/products';
import { listSuppliers } from '../api/suppliers';
import { useAuth } from '../hooks/useAuth';
import PageHeader from '../components/ui/PageHeader';
import { Card } from '../components/ui/Card';
import Button from '../components/ui/Button';
import DataTable from '../components/ui/DataTable';
import Modal from '../components/ui/Modal';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import { Field, Input, Select } from '../components/ui/Field';
import { StockLevelBadge } from '../components/ui/Badge';
import { formatCurrency, formatNumber } from '../utils/format';

const EMPTY_FORM = {
  sku: '', name: '', category: '', unit_of_measure: 'pcs', barcode: '',
  min_stock: 0, max_stock: 0, cost_price: 0, sale_price: 0, supplier_id: '',
};

export default function ProductsPage() {
  const { hasRole } = useAuth();
  const canWrite = hasRole('admin', 'warehouse_staff');
  const canDelete = hasRole('admin');
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);

  const { data: products = [], isLoading, isFetching } = useQuery({
    queryKey: ['products'],
    queryFn: listProducts,
  });
  const { data: suppliers = [] } = useQuery({ queryKey: ['suppliers'], queryFn: listSuppliers });

  const categories = useMemo(
    () => Array.from(new Set(products.map((p) => p.category).filter(Boolean))).sort(),
    [products]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      const matchesSearch = !q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q);
      const matchesCategory = categoryFilter === 'all' || p.category === categoryFilter;
      return matchesSearch && matchesCategory;
    });
  }, [products, search, categoryFilter]);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['products'] });

  const createMutation = useMutation({
    mutationFn: createProduct,
    onSuccess: () => {
      toast.success('Product created');
      invalidate();
      closeModal();
    },
    onError: (err) => setFormError(err.message),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }) => updateProduct(id, payload),
    onSuccess: () => {
      toast.success('Product updated');
      invalidate();
      closeModal();
    },
    onError: (err) => setFormError(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: deleteProduct,
    onSuccess: () => {
      toast.success('Product deleted');
      invalidate();
      setDeleteTarget(null);
    },
    onError: (err) => {
      toast.error(err.message);
      setDeleteTarget(null);
    },
  });

  function openCreateModal() {
    setEditingProduct(null);
    setForm(EMPTY_FORM);
    setFormError('');
    setModalOpen(true);
  }

  function openEditModal(product) {
    setEditingProduct(product);
    setForm({
      sku: product.sku,
      name: product.name,
      category: product.category || '',
      unit_of_measure: product.unit_of_measure || 'pcs',
      barcode: product.barcode || '',
      min_stock: product.min_stock ?? 0,
      max_stock: product.max_stock ?? 0,
      cost_price: product.cost_price ?? 0,
      sale_price: product.sale_price ?? 0,
      supplier_id: product.supplier_id || '',
    });
    setFormError('');
    setModalOpen(true);
  }

  function closeModal() {
    setModalOpen(false);
    setEditingProduct(null);
  }

  function handleSubmit(e) {
    e.preventDefault();
    setFormError('');
    if (!form.sku.trim() || !form.name.trim()) {
      setFormError('SKU and name are required.');
      return;
    }
    const payload = {
      ...form,
      min_stock: Number(form.min_stock) || 0,
      max_stock: Number(form.max_stock) || 0,
      cost_price: Number(form.cost_price) || 0,
      sale_price: Number(form.sale_price) || 0,
      supplier_id: form.supplier_id || null,
    };
    if (editingProduct) {
      updateMutation.mutate({ id: editingProduct.id, payload });
    } else {
      createMutation.mutate(payload);
    }
  }

  const columns = [
    { key: 'sku', header: 'SKU', render: (p) => <span className="font-medium text-ink">{p.sku}</span> },
    {
      key: 'name',
      header: 'Product',
      render: (p) => (
        <div>
          <p className="font-medium text-ink">{p.name}</p>
          <p className="text-xs text-ink-muted">{p.category || 'Uncategorized'}</p>
        </div>
      ),
    },
    { key: 'unit_of_measure', header: 'UoM' },
    {
      key: 'total_stock',
      header: 'Total stock',
      align: 'right',
      numeric: true,
      render: (p) => (
        <div className="flex items-center justify-end gap-2">
          <StockLevelBadge quantity={p.total_stock} minStock={p.min_stock} />
          <span>{formatNumber(p.total_stock)}</span>
        </div>
      ),
    },
    { key: 'cost_price', header: 'Cost', align: 'right', numeric: true, render: (p) => formatCurrency(p.cost_price) },
    { key: 'sale_price', header: 'Sale price', align: 'right', numeric: true, render: (p) => formatCurrency(p.sale_price) },
    { key: 'supplier_name', header: 'Supplier', render: (p) => p.supplier_name || <span className="text-ink-muted">—</span> },
  ];

  if (canWrite || canDelete) {
    columns.push({
      key: 'actions',
      header: '',
      align: 'right',
      render: (p) => (
        <div className="flex justify-end gap-1">
          {canWrite && (
            <button
              type="button"
              onClick={() => openEditModal(p)}
              className="rounded-md p-1.5 text-ink-muted hover:bg-page hover:text-accent"
              aria-label={`Edit ${p.name}`}
            >
              <Pencil size={15} />
            </button>
          )}
          {canDelete && (
            <button
              type="button"
              onClick={() => setDeleteTarget(p)}
              className="rounded-md p-1.5 text-ink-muted hover:bg-critical-soft hover:text-critical"
              aria-label={`Delete ${p.name}`}
            >
              <Trash2 size={15} />
            </button>
          )}
        </div>
      ),
    });
  }

  return (
    <div>
      <PageHeader
        title="Products"
        description={`${products.length} SKUs across the catalog`}
        action={
          canWrite && (
            <Button onClick={openCreateModal}>
              <Plus size={16} /> Add product
            </Button>
          )
        }
      />

      <Card className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center" padded>
        <div className="relative flex-1">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
          <Input
            placeholder="Search by name or SKU…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-8"
          />
        </div>
        <Select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="sm:w-56">
          <option value="all">All categories</option>
          {categories.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </Select>
      </Card>

      <DataTable
        columns={columns}
        rows={filtered}
        isLoading={isLoading}
        isRefreshing={isFetching && !isLoading}
        emptyIcon={Package}
        emptyTitle={search || categoryFilter !== 'all' ? 'No products match your filters' : 'No products yet'}
        emptyDescription={canWrite ? 'Add your first product to get started.' : undefined}
      />

      <Modal
        open={modalOpen}
        onClose={closeModal}
        title={editingProduct ? `Edit ${editingProduct.sku}` : 'Add product'}
        footer={
          <>
            <Button variant="secondary" onClick={closeModal}>Cancel</Button>
            <Button
              onClick={handleSubmit}
              loading={createMutation.isPending || updateMutation.isPending}
            >
              {editingProduct ? 'Save changes' : 'Create product'}
            </Button>
          </>
        }
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="SKU" required>
              <Input
                value={form.sku}
                disabled={!!editingProduct}
                onChange={(e) => setForm({ ...form, sku: e.target.value })}
                placeholder="ELEC-005"
              />
            </Field>
            <Field label="Unit of measure">
              <Input
                value={form.unit_of_measure}
                onChange={(e) => setForm({ ...form, unit_of_measure: e.target.value })}
                placeholder="pcs"
              />
            </Field>
          </div>
          <Field label="Name" required>
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Product name" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Category">
              <Input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} placeholder="Electronics" />
            </Field>
            <Field label="Barcode">
              <Input value={form.barcode} onChange={(e) => setForm({ ...form, barcode: e.target.value })} placeholder="Optional" />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Min stock" hint="Triggers a reorder alert at/below this level">
              <Input type="number" min="0" value={form.min_stock} onChange={(e) => setForm({ ...form, min_stock: e.target.value })} />
            </Field>
            <Field label="Max stock">
              <Input type="number" min="0" value={form.max_stock} onChange={(e) => setForm({ ...form, max_stock: e.target.value })} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Cost price">
              <Input type="number" min="0" step="0.01" value={form.cost_price} onChange={(e) => setForm({ ...form, cost_price: e.target.value })} />
            </Field>
            <Field label="Sale price">
              <Input type="number" min="0" step="0.01" value={form.sale_price} onChange={(e) => setForm({ ...form, sale_price: e.target.value })} />
            </Field>
          </div>
          <Field label="Supplier">
            <Select value={form.supplier_id} onChange={(e) => setForm({ ...form, supplier_id: e.target.value })}>
              <option value="">No supplier</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </Select>
          </Field>
          {formError && <p className="text-sm text-critical">{formError}</p>}
        </form>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteMutation.mutate(deleteTarget.id)}
        loading={deleteMutation.isPending}
        title="Delete product"
        confirmLabel="Delete"
        description={deleteTarget && `This permanently removes "${deleteTarget.name}" (${deleteTarget.sku}). Stock history tied to it stays in the audit trail.`}
      />
    </div>
  );
}
