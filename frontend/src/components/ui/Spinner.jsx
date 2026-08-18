import { Loader2 } from 'lucide-react';
import clsx from 'clsx';

export default function Spinner({ size = 20, className, label = 'Loading…' }) {
  return (
    <div className={clsx('flex items-center justify-center gap-2 text-ink-muted', className)}>
      <Loader2 size={size} className="animate-spin" />
      {label && <span className="text-sm">{label}</span>}
    </div>
  );
}
