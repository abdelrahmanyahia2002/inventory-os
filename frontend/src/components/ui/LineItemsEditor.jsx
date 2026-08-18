import { Plus, Trash2 } from 'lucide-react';
import { Select, Input } from './Field';
import Button from './Button';
import { formatCurrency } from '../../utils/format';

/**
 * Reusable line-item builder shared by the Purchase Order and Sales Order
 * create forms — product picker + quantity + price per row, an "Add line"
 * button, and a live computed total. The caller owns the array shape
 * ({ product_id, quantity, price }); price label/default differ per caller
 * (unit_cost vs unit_price) so it stays generic to both order types.
 */
export default function LineItemsEditor({ items, onChange, products, priceLabel = 'Unit price', getDefaultPrice }) {
  function updateItem(index, patch) {
    onChange(items.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  }
  function addItem() {
    onChange([...items, { product_id: '', quantity: '', price: '' }]);
  }
  function removeItem(index) {
    onChange(items.filter((_, i) => i !== index));
  }
  function handleProductChange(index, productId) {
    const product = products.find((p) => String(p.id) === String(productId));
    const defaultPrice = product && getDefaultPrice ? getDefaultPrice(product) : undefined;
    updateItem(index, {
      product_id: productId,
      price: defaultPrice != null ? String(defaultPrice) : items[index].price,
    });
  }

  const total = items.reduce((sum, item) => sum + (Number(item.quantity) || 0) * (Number(item.price) || 0), 0);

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-[1fr_4.5rem_5.5rem_1.75rem] gap-2 px-0.5 text-xs font-medium text-ink-muted">
        <span>Product</span>
        <span>Qty</span>
        <span>{priceLabel}</span>
        <span />
      </div>
      {items.map((item, index) => (
        <div key={index} className="grid grid-cols-[1fr_4.5rem_5.5rem_1.75rem] items-center gap-2">
          <Select value={item.product_id} onChange={(e) => handleProductChange(index, e.target.value)}>
            <option value="">Select…</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>{p.sku} — {p.name}</option>
            ))}
          </Select>
          <Input
            type="number"
            min="1"
            value={item.quantity}
            onChange={(e) => updateItem(index, { quantity: e.target.value })}
          />
          <Input
            type="number"
            min="0"
            step="0.01"
            value={item.price}
            onChange={(e) => updateItem(index, { price: e.target.value })}
          />
          <button
            type="button"
            onClick={() => removeItem(index)}
            disabled={items.length === 1}
            className="justify-self-center rounded-md p-1.5 text-ink-muted hover:bg-critical-soft hover:text-critical disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
            aria-label="Remove line"
          >
            <Trash2 size={14} />
          </button>
        </div>
      ))}
      <div className="flex items-center justify-between pt-1">
        <Button type="button" variant="ghost" size="sm" onClick={addItem}>
          <Plus size={14} /> Add line
        </Button>
        <p className="text-sm text-ink-secondary">
          Total: <span className="font-semibold text-ink">{formatCurrency(total)}</span>
        </p>
      </div>
    </div>
  );
}
