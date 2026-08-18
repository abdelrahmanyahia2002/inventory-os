import {
  CheckCircle2, AlertTriangle, AlertOctagon, MinusCircle,
  ShieldCheck, Warehouse, Eye,
  ArrowDownToLine, ArrowUpFromLine, ArrowLeftRight, Undo2, ScanLine,
} from 'lucide-react';
import { titleCase } from '../../utils/format';
import { SEQUENTIAL } from '../../utils/chartColors';

// Status is a small FIXED palette with reserved meaning — never color alone,
// always icon + label. See dataviz skill (palette.md / color-formula.md).
const STATUS_TONES = {
  good: { color: 'var(--color-good)', soft: 'var(--color-good-soft)', Icon: CheckCircle2 },
  warning: { color: 'var(--color-warning)', soft: 'var(--color-warning-soft)', Icon: AlertTriangle },
  serious: { color: 'var(--color-serious)', soft: 'var(--color-serious-soft)', Icon: AlertTriangle },
  critical: { color: 'var(--color-critical)', soft: 'var(--color-critical-soft)', Icon: AlertOctagon },
  neutral: { color: 'var(--color-ink-muted)', soft: 'var(--color-neutral-soft)', Icon: MinusCircle },
};

export function StatusPill({ tone = 'neutral', label, icon }) {
  const meta = STATUS_TONES[tone] || STATUS_TONES.neutral;
  const Icon = icon || meta.Icon;
  return (
    <span
      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium text-ink"
      style={{ background: meta.soft }}
    >
      <Icon size={13} style={{ color: meta.color }} strokeWidth={2.25} />
      {label}
    </span>
  );
}

const AGING_TONE = { active: 'good', slow_moving: 'warning', dead_stock: 'critical' };
const AGING_LABEL = { active: 'Active', slow_moving: 'Slow moving', dead_stock: 'Dead stock' };
export function AgingBadge({ bucket }) {
  return <StatusPill tone={AGING_TONE[bucket] || 'neutral'} label={AGING_LABEL[bucket] || titleCase(bucket)} />;
}

const ALERT_TONE = { open: 'critical', ordered: 'warning', dismissed: 'neutral' };
export function AlertStatusBadge({ status }) {
  return <StatusPill tone={ALERT_TONE[status] || 'neutral'} label={titleCase(status)} />;
}

// Order status tones follow the same rule the alerts badge established:
// "needs a decision" reads warning, "done" reads good, "inactive" (draft,
// same idea as a dismissed alert) stays neutral rather than alarming red.
const PO_STATUS_TONE = { draft: 'neutral', approved: 'warning', received: 'good', cancelled: 'neutral' };
export function PurchaseOrderStatusBadge({ status }) {
  return <StatusPill tone={PO_STATUS_TONE[status] || 'neutral'} label={titleCase(status)} />;
}

const SO_STATUS_TONE = { draft: 'neutral', confirmed: 'warning', fulfilled: 'good', cancelled: 'neutral' };
export function SalesOrderStatusBadge({ status }) {
  return <StatusPill tone={SO_STATUS_TONE[status] || 'neutral'} label={titleCase(status)} />;
}

export function StockLevelBadge({ quantity, minStock }) {
  const qty = Number(quantity) || 0;
  const min = Number(minStock) || 0;
  if (qty <= 0) return <StatusPill tone="critical" label="Out of stock" />;
  if (qty <= min) return <StatusPill tone="warning" label="Low stock" />;
  return null; // healthy stock isn't flagged — only exceptions get color
}

// Roles / movement types are identity, not state — neutral pill + icon,
// deliberately outside the status/categorical channels.
const ROLE_META = {
  admin: { label: 'Admin', Icon: ShieldCheck },
  warehouse_staff: { label: 'Warehouse Staff', Icon: Warehouse },
  viewer: { label: 'Viewer', Icon: Eye },
};
export function RoleBadge({ role }) {
  const meta = ROLE_META[role] || { label: titleCase(role), Icon: Eye };
  const { Icon } = meta;
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-border bg-page px-2.5 py-1 text-xs font-medium text-ink-secondary">
      <Icon size={13} />
      {meta.label}
    </span>
  );
}

const MOVEMENT_META = {
  receipt: { label: 'Receipt', Icon: ArrowDownToLine },
  issue: { label: 'Issue', Icon: ArrowUpFromLine },
  transfer: { label: 'Transfer', Icon: ArrowLeftRight },
  return: { label: 'Return', Icon: Undo2 },
  adjustment: { label: 'Adjustment', Icon: ScanLine },
};
// ABC band is ordinal (A > B > C), so it wears the one-hue sequential ramp
// (dark = A, the most valuable tier) rather than a categorical/status color.
const BAND_COLOR = { A: SEQUENTIAL[500], B: SEQUENTIAL[350], C: SEQUENTIAL[250] };
export function BandBadge({ band }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-border bg-page px-2.5 py-1 text-xs font-medium text-ink">
      <span className="h-2 w-2 rounded-full" style={{ background: BAND_COLOR[band] || SEQUENTIAL[250] }} />
      Band {band}
    </span>
  );
}

export function MovementTypeBadge({ type }) {
  const meta = MOVEMENT_META[type] || { label: titleCase(type), Icon: ArrowLeftRight };
  const { Icon } = meta;
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-border bg-page px-2.5 py-1 text-xs font-medium text-ink-secondary">
      <Icon size={13} />
      {meta.label}
    </span>
  );
}
