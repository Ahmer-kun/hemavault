import { useState, type ReactNode } from 'react';
import { EmptyState } from './States';

export interface Column<T> {
  header: ReactNode;
  cell: (row: T) => ReactNode;
  align?: 'left' | 'right';
  headerSrOnly?: boolean;
  className?: string;
  /** Enables an accessible sort button for this column. */
  sortKey?: string;
  /** Accessible name override for the sort button when the header is not plain text. */
  sortLabel?: string;
}

export type DataTableSortDirection = 'asc' | 'desc';
export type DataTableSort = { key: string; direction: DataTableSortDirection } | null;

function nextSort(current: DataTableSort, key: string): DataTableSort {
  if (!current || current.key !== key) return { key, direction: 'asc' };
  if (current.direction === 'asc') return { key, direction: 'desc' };
  return null;
}

export function DataTable<T>({
  caption,
  captionHidden = false,
  columns,
  rows,
  getRowKey,
  emptyTitle = 'No records found',
  emptyDescription,
  emptyAction,
  footer,
  sort,
  onSortChange,
}: {
  caption: string;
  captionHidden?: boolean;
  columns: Array<Column<T>>;
  rows: T[];
  getRowKey: (row: T) => string;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: ReactNode;
  footer?: ReactNode;
  /** Pass a value to control sorting; omit it to let the table manage its own state. */
  sort?: DataTableSort;
  onSortChange?: (sort: DataTableSort) => void;
}) {
  const [internalSort, setInternalSort] = useState<DataTableSort>(null);
  const activeSort = sort === undefined ? internalSort : sort;

  function handleSort(key: string) {
    const value = nextSort(activeSort, key);
    if (sort === undefined) setInternalSort(value);
    onSortChange?.(value);
  }

  if (rows.length === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} action={emptyAction} />;
  }

  return (
    <div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[42rem] border-collapse text-left text-sm">
          <caption
            className={captionHidden ? 'sr-only' : 'px-4 py-3 text-left text-sm text-ink-muted'}
          >
            {caption}
          </caption>
          <thead>
            <tr className="border-b border-line bg-canvas/60">
              {columns.map((column, index) => {
                const sortKey = column.sortKey;
                const isSorted = sortKey !== undefined && activeSort?.key === sortKey;
                const ariaSort =
                  sortKey === undefined
                    ? undefined
                    : isSorted && activeSort?.direction === 'desc'
                      ? 'descending'
                      : isSorted
                        ? 'ascending'
                        : 'none';
                const headerContent = column.headerSrOnly ? (
                  <span className="sr-only">{column.header}</span>
                ) : (
                  column.header
                );
                return (
                  <th
                    key={index}
                    scope="col"
                    aria-sort={ariaSort}
                    className={[
                      'whitespace-nowrap px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-ink-muted',
                      column.align === 'right' ? 'text-right' : 'text-left',
                      column.className ?? '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                  >
                    {sortKey ? (
                      <button
                        type="button"
                        onClick={() => handleSort(sortKey)}
                        aria-label={
                          column.sortLabel ??
                          (typeof column.header === 'string'
                            ? `Sort by ${column.header}`
                            : `Sort column ${index + 1}`)
                        }
                        className="inline-flex items-center gap-1 rounded-control px-1 py-0.5 hover:text-ink hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
                      >
                        {headerContent}
                        <span aria-hidden="true" className="text-[10px]">
                          {isSorted ? (activeSort?.direction === 'asc' ? '▲' : '▼') : '↕'}
                        </span>
                      </button>
                    ) : (
                      headerContent
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={getRowKey(row)}
                className="border-b border-line last:border-b-0 hover:bg-canvas/40"
              >
                {columns.map((column, index) => (
                  <td
                    key={index}
                    className={[
                      'px-4 py-2.5 align-top text-ink',
                      column.align === 'right' ? 'text-right' : 'text-left',
                      column.className ?? '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                  >
                    {column.cell(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {footer}
    </div>
  );
}
