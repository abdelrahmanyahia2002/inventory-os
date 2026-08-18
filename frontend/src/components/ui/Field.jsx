import clsx from 'clsx';

const fieldClasses =
  'w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-muted ' +
  'focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent disabled:bg-page disabled:text-ink-muted';

export function Field({ label, required, error, hint, children, htmlFor }) {
  return (
    <label className="block" htmlFor={htmlFor}>
      {label && (
        <span className="mb-1.5 block text-xs font-medium text-ink-secondary">
          {label}
          {required && <span className="text-critical"> *</span>}
        </span>
      )}
      {children}
      {error && <span className="mt-1 block text-xs text-critical">{error}</span>}
      {!error && hint && <span className="mt-1 block text-xs text-ink-muted">{hint}</span>}
    </label>
  );
}

export function Input({ className, ...rest }) {
  return <input className={clsx(fieldClasses, className)} {...rest} />;
}

export function Textarea({ className, rows = 3, ...rest }) {
  return <textarea rows={rows} className={clsx(fieldClasses, className)} {...rest} />;
}

export function Select({ className, children, ...rest }) {
  return (
    <select className={clsx(fieldClasses, 'bg-surface', className)} {...rest}>
      {children}
    </select>
  );
}
