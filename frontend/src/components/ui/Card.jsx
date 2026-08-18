import clsx from 'clsx';

export function Card({ className, children, padded = true, ...rest }) {
  return (
    <div
      className={clsx(
        'rounded-xl border border-border bg-surface shadow-sm',
        padded && 'p-5',
        className
      )}
      {...rest}
    >
      {children}
    </div>
  );
}

export function CardHeader({ title, subtitle, action, className }) {
  return (
    <div className={clsx('mb-4 flex items-start justify-between gap-3', className)}>
      <div>
        <h3 className="text-sm font-semibold text-ink">{title}</h3>
        {subtitle && <p className="mt-0.5 text-xs text-ink-muted">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}
