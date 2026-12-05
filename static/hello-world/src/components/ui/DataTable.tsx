import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, Inbox } from 'lucide-react';
import { t } from '../../i18n';
import { cn } from '../../utils/cn';
import { Button } from './Button';
import { EmptyState } from './EmptyState';
import { TableSkeleton } from './Skeleton';

export type Column<T> = {
  key: string;
  header: string;
  render: (row: T) => ReactNode;
  sortValue?: (row: T) => string | number;
  align?: 'left' | 'right' | 'center';
  className?: string;
  headerClassName?: string;
  hideBelow?: 'sm' | 'md' | 'lg' | 'xl';
};

const HIDE_CLASSES: Record<NonNullable<Column<unknown>['hideBelow']>, string> = {
  sm: 'hidden sm:table-cell',
  md: 'hidden md:table-cell',
  lg: 'hidden lg:table-cell',
  xl: 'hidden xl:table-cell',
};

const ALIGN_CLASSES: Record<'left' | 'right' | 'center', string> = {
  left: 'text-left',
  right: 'text-right',
  center: 'text-center',
};

type SortState = { key: string; direction: 'asc' | 'desc' } | null;

type DataTableProps<T extends { id: string }> = {
  columns: Array<Column<T>>;
  rows: T[];
  loading?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: ReactNode;
  onRowClick?: (row: T) => void;
  rowClassName?: (row: T) => string;
  initialSort?: SortState;
  className?: string;
  footer?: ReactNode;
};

/**
 * Generic sortable table.
 *
 * Sorting is driven by each column's `sortValue`, keeping rendering and ordering
 * concerns separate. The table scrolls horizontally rather than squashing
 * columns on tablets.
 */
export function DataTable<T extends { id: string }>({
  columns,
  rows,
  loading = false,
  emptyTitle = 'No records found',
  emptyDescription = 'Try adjusting your search or filters.',
  emptyAction,
  onRowClick,
  rowClassName,
  initialSort = null,
  className,
  footer,
}: DataTableProps<T>) {
  const [sort, setSort] = useState<SortState>(initialSort);
  const [requestedPage, setPage] = useState(0);

  const sortedRows = useMemo(() => {
    if (!sort) return rows;
    const column = columns.find((item) => item.key === sort.key);
    if (!column?.sortValue) return rows;

    return [...rows].sort((a, b) => {
      const valueA = column.sortValue!(a);
      const valueB = column.sortValue!(b);
      let comparison = 0;

      if (typeof valueA === 'number' && typeof valueB === 'number') {
        comparison = valueA - valueB;
      } else {
        comparison = String(valueA).localeCompare(String(valueB), 'en', { numeric: true });
      }

      return sort.direction === 'asc' ? comparison : -comparison;
    });
  }, [rows, columns, sort]);
  const pageSize = 20;
  const lastPage = Math.max(0, Math.ceil(sortedRows.length / pageSize) - 1);
  const page = Math.min(requestedPage, lastPage);
  const start = page * pageSize;

  const toggleSort = (column: Column<T>) => {
    if (!column.sortValue) return;
    setPage(0);
    setSort((current) => {
      if (!current || current.key !== column.key) return { key: column.key, direction: 'asc' };
      if (current.direction === 'asc') return { key: column.key, direction: 'desc' };
      return null;
    });
  };

  return (
    <>
    <div className={cn('w-full overflow-x-auto', className)}>
      <table className="w-full min-w-[640px] border-collapse text-left">
        <thead>
          <tr>
            {columns.map((column) => {
              const active = sort?.key === column.key;
              const ariaSort = active ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none';
              return (
                <th
                  key={column.key}
                  scope="col"
                  aria-sort={column.sortValue ? ariaSort : undefined}
                  className={cn(
                    'bh-table-head',
                    ALIGN_CLASSES[column.align ?? 'left'],
                    column.hideBelow && HIDE_CLASSES[column.hideBelow],
                    column.headerClassName,
                  )}
                >
                  {column.sortValue ? (
                    <button
                      type="button"
                      onClick={() => toggleSort(column)}
                      className={cn(
                        'inline-flex items-center gap-1 rounded text-2xs font-semibold uppercase tracking-wider transition-colors hover:text-ink',
                        active && 'text-ink',
                      )}
                    >
                      {t(column.header)}
                      {active ? (
                        sort.direction === 'asc' ? (
                          <ArrowUp size={12} aria-hidden="true" />
                        ) : (
                          <ArrowDown size={12} aria-hidden="true" />
                        )
                      ) : (
                        <ArrowUpDown size={12} className="opacity-50" aria-hidden="true" />
                      )}
                    </button>
                  ) : (
                    t(column.header)
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className="[&>tr:last-child>td]:border-b-0">
          {loading ? (
            <TableSkeleton rows={5} columns={columns.length} />
          ) : sortedRows.length === 0 ? (
            <tr>
              <td colSpan={columns.length}>
                <EmptyState
                  icon={Inbox}
                  title={emptyTitle}
                  description={emptyDescription}
                  action={emptyAction}
                  compact
                />
              </td>
            </tr>
          ) : (
            sortedRows.slice(start, start + pageSize).map((row) => (
              <tr
                key={row.id}
                className={cn(
                  'transition-colors',
                  onRowClick && 'cursor-pointer hover:bg-raised/70',
                  rowClassName?.(row),
                )}
                onClick={onRowClick ? (event) => {
                  if (event.target instanceof Element && event.target.closest('button, a, input, select, textarea')) return;
                  onRowClick(row);
                } : undefined}
                tabIndex={onRowClick ? 0 : undefined}
                onKeyDown={
                  onRowClick
                    ? (event) => {
                        if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
                          event.preventDefault();
                          onRowClick(row);
                        }
                      }
                    : undefined
                }
              >
                {columns.map((column) => (
                  <td
                    key={column.key}
                    className={cn(
                      'bh-table-cell',
                      ALIGN_CLASSES[column.align ?? 'left'],
                      column.hideBelow && HIDE_CLASSES[column.hideBelow],
                      column.className,
                    )}
                  >
                    {column.render(row)}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
      {footer}
    </div>
    {!loading && lastPage > 0 && <div aria-label={t("Table pagination")}
      className="flex flex-wrap items-center justify-between gap-2 border-t border-line p-3">
      <span aria-live="polite" className="text-xs text-muted">
        {start + 1}–{Math.min(start + pageSize, sortedRows.length)} {t("of")} {sortedRows.length}
      </span>
      <div className="flex gap-2">
        <Button size="xs" disabled={page === 0} onClick={() => setPage(Math.max(0, page - 1))}>{t("Previous")}</Button>
        <Button size="xs" disabled={page === lastPage} onClick={() => setPage(page + 1)}>{t("Next")}</Button>
      </div>
    </div>}
    </>
  );
}
