import clsx from 'clsx';
import EmptyState from './EmptyState';

/**
 * Generic table shell used by every list page in the app.
 *
 * columns: [{ key, header, render(row), align, numeric, className }]
 * rows: array of records
 * keyField: field (or fn) used as the React key
 * isLoading: true on first load with no data yet -> skeleton rows
 * isRefreshing: true on a background refetch with data already showing ->
 *   dim instead of flashing a skeleton (see dataviz anti-patterns: no
 *   skeleton flash on refetch)
 */
export default function DataTable({
  columns,
  rows = [],
  keyField = 'id',
  isLoading = false,
  isRefreshing = false,
  emptyTitle = 'No records yet',
  emptyDescription,
  emptyIcon,
  onRowClick,
}) {
  const getKey = (row, idx) =>
    typeof keyField === 'function' ? keyField(row) : row[keyField] ?? idx;

  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-surface">
      <table className="w-full min-w-[640px] border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-hairline">
            {columns.map((col) => (
              <th
                key={col.key}
                className={clsx(
                  'px-4 py-3 text-xs font-semibold uppercase tracking-wide text-ink-muted',
                  col.align === 'right' && 'text-right',
                  col.className
                )}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody
          className={clsx(
            'divide-y divide-hairline transition-opacity',
            isRefreshing && 'opacity-60'
          )}
        >
          {isLoading && rows.length === 0 &&
            Array.from({ length: 5 }).map((_, i) => (
              <tr key={`skeleton-${i}`}>
                {columns.map((col) => (
                  <td key={col.key} className="px-4 py-3.5">
                    <div className="h-3.5 w-full max-w-[10rem] animate-pulse rounded bg-page" />
                  </td>
                ))}
              </tr>
            ))}

          {!isLoading && rows.length === 0 && (
            <tr>
              <td colSpan={columns.length} className="p-0">
                <EmptyState icon={emptyIcon} title={emptyTitle} description={emptyDescription} />
              </td>
            </tr>
          )}

          {rows.map((row, idx) => (
            <tr
              key={getKey(row, idx)}
              className={clsx('hover:bg-page/70', onRowClick && 'cursor-pointer')}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
            >
              {columns.map((col) => (
                <td
                  key={col.key}
                  className={clsx(
                    'px-4 py-3.5 align-middle text-ink-secondary',
                    col.align === 'right' && 'text-right',
                    col.numeric && 'tabular',
                    col.cellClassName
                  )}
                >
                  {col.render ? col.render(row) : row[col.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
