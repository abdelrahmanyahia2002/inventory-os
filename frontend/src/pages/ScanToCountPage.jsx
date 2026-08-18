import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import clsx from 'clsx';
import { Html5Qrcode } from 'html5-qrcode';
import { QRCodeSVG } from 'qrcode.react';
import {
  Camera, CameraOff, Search, Printer, PackageSearch, ScanLine,
  ArrowDown, ArrowUp, Check, RotateCcw,
} from 'lucide-react';
import { listProducts } from '../api/products';
import { listWarehouses } from '../api/warehouses';
import { listStock } from '../api/stock';
import { adjustStockCount } from '../api/movements';
import { useAuth } from '../hooks/useAuth';
import PageHeader from '../components/ui/PageHeader';
import { Card } from '../components/ui/Card';
import Button from '../components/ui/Button';
import { Field, Input, Select } from '../components/ui/Field';
import EmptyState from '../components/ui/EmptyState';
import { formatNumber } from '../utils/format';

const TABS = [
  { key: 'scan', label: 'Scan to Count' },
  { key: 'labels', label: 'Print Labels' },
];

const CAMERA_REGION_ID = 'scan-to-count-camera-region';

export default function ScanToCountPage() {
  const { hasRole } = useAuth();
  const canCount = hasRole('admin', 'warehouse_staff');
  const [tab, setTab] = useState('scan');

  const { data: products = [] } = useQuery({ queryKey: ['products'], queryFn: listProducts });
  const { data: warehouses = [] } = useQuery({ queryKey: ['warehouses'], queryFn: listWarehouses });

  return (
    <div>
      <PageHeader
        title="Scan to Count"
        description="Scan (or type) a product barcode/QR to reconcile system stock against a physical count."
      />

      <div className="mb-4 flex gap-1 rounded-xl border border-border bg-surface p-1 sm:inline-flex">
        {TABS.map((t) => (
          <button
            key={t.key}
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

      {tab === 'scan' ? (
        canCount ? (
          <ScanToCountTab products={products} warehouses={warehouses} />
        ) : (
          <Card>
            <EmptyState
              icon={ScanLine}
              title="Viewer role is read-only here"
              description="Ask an admin or warehouse staff member to run a cycle count."
            />
          </Card>
        )
      ) : (
        <PrintLabelsTab products={products} />
      )}
    </div>
  );
}

function ScanToCountTab({ products, warehouses }) {
  const queryClient = useQueryClient();

  const [warehouseId, setWarehouseId] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [manualBarcode, setManualBarcode] = useState('');
  const [matchedProduct, setMatchedProduct] = useState(null);
  const [notFoundBarcode, setNotFoundBarcode] = useState('');
  const [countedQty, setCountedQty] = useState('');
  const [sessionLog, setSessionLog] = useState([]);

  const html5QrCodeRef = useRef(null);
  const handledRef = useRef(false);

  const { data: stockRows = [] } = useQuery({
    queryKey: ['stock-preview', matchedProduct?.id, warehouseId],
    queryFn: () => listStock({ product_id: matchedProduct.id, warehouse_id: warehouseId }),
    enabled: !!matchedProduct && !!warehouseId,
  });
  const systemQty = stockRows[0]?.quantity ?? 0;

  async function stopCamera() {
    const instance = html5QrCodeRef.current;
    html5QrCodeRef.current = null;
    setCameraActive(false);
    if (!instance) return;
    try {
      await instance.stop();
      instance.clear();
    } catch {
      // Already stopped/cleared — nothing to do.
    }
  }

  useEffect(() => () => { stopCamera(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function lookupBarcode(code) {
    const trimmed = code.trim();
    if (!trimmed) return;
    const product = products.find(
      (p) => p.barcode?.toLowerCase() === trimmed.toLowerCase() || p.sku?.toLowerCase() === trimmed.toLowerCase()
    );
    if (product) {
      setMatchedProduct(product);
      setNotFoundBarcode('');
      setCountedQty('');
    } else {
      setMatchedProduct(null);
      setNotFoundBarcode(trimmed);
    }
  }

  async function startCamera() {
    setCameraError('');
    setNotFoundBarcode('');
    handledRef.current = false;
    try {
      // Constructing Html5Qrcode validates the target element exists —
      // must happen inside the try too, not just .start(), since it throws
      // synchronously (which otherwise becomes an unhandled rejection here).
      const instance = new Html5Qrcode(CAMERA_REGION_ID);
      html5QrCodeRef.current = instance;
      await instance.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: 220 },
        (decodedText) => {
          if (handledRef.current) return; // ignore repeat frames until we've reset
          handledRef.current = true;
          stopCamera();
          lookupBarcode(decodedText);
        },
        () => {} // per-frame "no code found" — expected constantly, ignore
      );
      setCameraActive(true);
    } catch (err) {
      html5QrCodeRef.current = null;
      setCameraActive(false);
      setCameraError(
        'Could not start the camera (permission denied, no camera, or unsupported browser). ' +
        'Use the barcode field below instead — it works with a USB/handheld scanner too, since those just type the code.'
      );
    }
  }

  function handleManualSubmit(e) {
    e.preventDefault();
    lookupBarcode(manualBarcode);
    setManualBarcode('');
  }

  const mutation = useMutation({
    mutationFn: () => {
      const qty = Number(countedQty);
      if (countedQty === '' || Number.isNaN(qty) || qty < 0) {
        throw new Error('Enter a valid counted quantity (0 or more).');
      }
      return adjustStockCount({
        product_id: matchedProduct.id,
        warehouse_id: Number(warehouseId),
        counted_quantity: qty,
        reference_doc: 'Cycle count (scanned)',
      });
    },
    onSuccess: (result) => {
      const warehouseName = warehouses.find((w) => String(w.id) === String(warehouseId))?.name;
      setSessionLog((log) => [
        {
          key: `${matchedProduct.id}-${Date.now()}`,
          product: matchedProduct,
          warehouseName,
          systemQty,
          countedQty: Number(countedQty),
          delta: result.delta,
        },
        ...log,
      ]);
      if (result.delta === 0) {
        toast.success(`${matchedProduct.sku}: count matches — no adjustment needed`);
      } else {
        toast.success(
          `${matchedProduct.sku}: ${result.delta > 0 ? '+' : ''}${result.delta} adjustment posted`
        );
      }
      queryClient.invalidateQueries({ queryKey: ['stock'] });
      queryClient.invalidateQueries({ queryKey: ['stock-preview'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['movements'] });
      queryClient.invalidateQueries({ queryKey: ['alerts'] });
      resetMatch();
    },
    onError: (err) => toast.error(err.message),
  });

  function resetMatch() {
    setMatchedProduct(null);
    setNotFoundBarcode('');
    setCountedQty('');
  }

  const delta = matchedProduct && countedQty !== '' ? Number(countedQty) - systemQty : null;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[22rem_1fr]">
      <Card className="space-y-4">
        <Field label="Warehouse" required hint="Counts are compared against this warehouse's stock">
          <Select value={warehouseId} onChange={(e) => { setWarehouseId(e.target.value); resetMatch(); }}>
            <option value="">Select a warehouse…</option>
            {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
          </Select>
        </Field>

        <div className="space-y-2">
          {/* Always mounted (never conditionally rendered) — html5-qrcode
              needs this element to exist in the DOM *before* .start() is
              called, and looks it up by this fixed id. Visibility toggles
              via CSS instead of mount/unmount. */}
          <div className={clsx('relative overflow-hidden rounded-lg border border-border bg-page', !cameraActive && 'h-40')}>
            <div id={CAMERA_REGION_ID} />
            {!cameraActive && (
              <div className="absolute inset-0 flex items-center justify-center text-xs text-ink-muted">
                Camera preview will appear here
              </div>
            )}
          </div>
          {cameraActive ? (
            <Button variant="secondary" className="w-full" onClick={stopCamera}>
              <CameraOff size={15} /> Stop camera
            </Button>
          ) : (
            <Button variant="secondary" className="w-full" onClick={startCamera} disabled={!warehouseId}>
              <Camera size={15} /> Scan with camera
            </Button>
          )}
          {cameraError && <p className="mt-2 text-xs text-critical">{cameraError}</p>}
          {!warehouseId && <p className="mt-2 text-xs text-ink-muted">Select a warehouse first.</p>}
        </div>

        <div className="flex items-center gap-2 text-xs text-ink-muted">
          <div className="h-px flex-1 bg-hairline" /> or type it <div className="h-px flex-1 bg-hairline" />
        </div>

        <form onSubmit={handleManualSubmit} className="space-y-2">
          <Field label="Barcode / SKU" hint="Also matches a USB handheld scanner, which just types + Enter">
            <div className="flex gap-2">
              <Input
                value={manualBarcode}
                onChange={(e) => setManualBarcode(e.target.value)}
                placeholder="ELEC-001"
                disabled={!warehouseId}
                autoFocus
              />
              <Button type="submit" variant="secondary" disabled={!warehouseId || !manualBarcode.trim()}>
                <Search size={15} />
              </Button>
            </div>
          </Field>
        </form>

        {notFoundBarcode && (
          <p className="rounded-lg bg-critical-soft px-3 py-2 text-xs text-ink">
            No product matches barcode "{notFoundBarcode}".
          </p>
        )}
      </Card>

      <div className="space-y-4">
        {matchedProduct ? (
          <Card>
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <p className="text-xs text-ink-muted">{matchedProduct.sku}</p>
                <h3 className="text-base font-semibold text-ink">{matchedProduct.name}</h3>
              </div>
              <Button variant="ghost" size="sm" onClick={resetMatch}>
                <RotateCcw size={13} /> Cancel
              </Button>
            </div>

            <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div className="rounded-lg bg-page px-3 py-2.5">
                <p className="text-xs text-ink-muted">System quantity</p>
                <p className="mt-0.5 text-lg font-semibold text-ink">{formatNumber(systemQty)}</p>
              </div>
              <Field label="Counted quantity" required>
                <Input
                  type="number"
                  min="0"
                  value={countedQty}
                  onChange={(e) => setCountedQty(e.target.value)}
                  autoFocus
                />
              </Field>
              <div className="rounded-lg bg-page px-3 py-2.5">
                <p className="text-xs text-ink-muted">Adjustment</p>
                <p className={clsx(
                  'mt-0.5 flex items-center gap-1 text-lg font-semibold',
                  delta == null ? 'text-ink-muted' : delta === 0 ? 'text-good' : delta > 0 ? 'text-good' : 'text-critical'
                )}>
                  {delta != null && delta !== 0 && (delta > 0 ? <ArrowUp size={16} /> : <ArrowDown size={16} />)}
                  {delta == null ? '—' : delta > 0 ? `+${delta}` : delta}
                </p>
              </div>
            </div>

            <Button onClick={() => mutation.mutate()} loading={mutation.isPending} disabled={countedQty === ''}>
              <Check size={15} /> Submit count
            </Button>
          </Card>
        ) : (
          <Card>
            <EmptyState
              icon={PackageSearch}
              title="No item scanned yet"
              description="Scan a QR/barcode or type a SKU to look up a product and compare it against this warehouse's system quantity."
            />
          </Card>
        )}

        {sessionLog.length > 0 && (
          <Card>
            <h3 className="mb-3 text-sm font-semibold text-ink">This session ({sessionLog.length})</h3>
            <div className="space-y-2">
              {sessionLog.map((entry) => (
                <div key={entry.key} className="flex items-center justify-between rounded-lg bg-page px-3 py-2 text-sm">
                  <div>
                    <p className="font-medium text-ink">{entry.product.name}</p>
                    <p className="text-xs text-ink-muted">{entry.product.sku} · {entry.warehouseName}</p>
                  </div>
                  <div className="text-right">
                    <p className="tabular text-ink-secondary">{entry.systemQty} → {entry.countedQty}</p>
                    <p className={clsx('tabular text-xs font-medium', entry.delta === 0 ? 'text-ink-muted' : entry.delta > 0 ? 'text-good' : 'text-critical')}>
                      {entry.delta > 0 ? `+${entry.delta}` : entry.delta}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}

function PrintLabelsTab({ products }) {
  const [search, setSearch] = useState('');

  const filtered = search.trim()
    ? products.filter((p) =>
        p.name.toLowerCase().includes(search.trim().toLowerCase()) ||
        p.sku.toLowerCase().includes(search.trim().toLowerCase())
      )
    : products;

  return (
    <div>
      <Card className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between" padded>
        <div className="relative max-w-xs flex-1">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
          <Input
            placeholder="Filter products…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-8"
          />
        </div>
        <Button onClick={() => window.print()} disabled={filtered.length === 0}>
          <Printer size={16} /> Print {filtered.length} label{filtered.length === 1 ? '' : 's'}
        </Button>
      </Card>

      {filtered.length === 0 ? (
        <Card><EmptyState icon={PackageSearch} title="No products match" /></Card>
      ) : (
        <div id="label-print-area" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {filtered.map((p) => (
            <div key={p.id} className="flex flex-col items-center gap-2 rounded-xl border border-border bg-surface p-4 text-center break-inside-avoid">
              <QRCodeSVG value={p.barcode || p.sku} size={104} marginSize={2} />
              <div>
                <p className="text-sm font-semibold text-ink">{p.sku}</p>
                <p className="text-xs text-ink-muted">{p.name}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
