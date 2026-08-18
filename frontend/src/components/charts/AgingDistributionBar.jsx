import { useState } from 'react';
import { STATUS } from '../../utils/chartColors';

const SEGMENTS = [
  { key: 'active', label: 'Active', color: STATUS.good },
  { key: 'slow_moving', label: 'Slow moving', color: STATUS.warning },
  { key: 'dead_stock', label: 'Dead stock', color: STATUS.critical },
];

// Part-to-whole over 3 buckets -> a single stacked bar. Status colors here
// because aging bucket literally IS a health state, not a nominal category.
export default function AgingDistributionBar({ buckets }) {
  const [hovered, setHovered] = useState(null);
  const total = buckets.total || 0;

  if (total === 0) {
    return <p className="text-sm text-ink-muted">No active batches to show yet.</p>;
  }

  return (
    <div>
      <div className="flex h-8 w-full overflow-hidden rounded-md" style={{ gap: 2 }}>
        {SEGMENTS.map((seg) => {
          const count = buckets[seg.key] || 0;
          const pct = (count / total) * 100;
          if (pct <= 0) return null;
          return (
            <div
              key={seg.key}
              className="relative flex items-center justify-center transition-opacity"
              style={{ width: `${pct}%`, background: seg.color, opacity: hovered && hovered !== seg.key ? 0.5 : 1 }}
              onMouseEnter={() => setHovered(seg.key)}
              onMouseLeave={() => setHovered(null)}
              tabIndex={0}
              onFocus={() => setHovered(seg.key)}
              onBlur={() => setHovered(null)}
            >
              {pct > 12 && <span className="text-xs font-medium text-white">{Math.round(pct)}%</span>}
              {hovered === seg.key && (
                <div className="absolute -top-9 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-md bg-ink px-2 py-1 text-xs font-medium text-white shadow-lg">
                  {seg.label}: {count} batch{count === 1 ? '' : 'es'} ({Math.round(pct)}%)
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap gap-4">
        {SEGMENTS.map((seg) => (
          <div key={seg.key} className="flex items-center gap-1.5 text-xs text-ink-secondary">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: seg.color }} />
            {seg.label} <span className="text-ink-muted">({buckets[seg.key] || 0})</span>
          </div>
        ))}
      </div>
    </div>
  );
}
