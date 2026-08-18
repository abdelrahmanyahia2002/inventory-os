import clsx from 'clsx';
import { Card } from './Card';

/**
 * Stat tile contract (dataviz skill): label (sentence case, no trailing
 * colon) + value (semibold, proportional figures — never tabular-nums here)
 * + optional icon + optional hint. No delta/sparkline: the API doesn't
 * expose a prior-period comparison, so we don't fabricate a trend.
 */
export default function StatTile({ label, value, icon: Icon, tone = 'accent', hint }) {
  return (
    <Card className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-xs font-medium text-ink-muted">{label}</p>
        <p className="mt-1.5 truncate text-2xl font-semibold text-ink">{value}</p>
        {hint && <p className="mt-1 text-xs text-ink-muted">{hint}</p>}
      </div>
      {Icon && (
        <div
          className={clsx(
            'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg',
            tone === 'accent' && 'bg-accent-soft text-accent',
            tone === 'critical' && 'bg-critical-soft text-critical',
            tone === 'good' && 'bg-good-soft text-good',
            tone === 'warning' && 'bg-warning-soft text-warning'
          )}
        >
          <Icon size={18} />
        </div>
      )}
    </Card>
  );
}
