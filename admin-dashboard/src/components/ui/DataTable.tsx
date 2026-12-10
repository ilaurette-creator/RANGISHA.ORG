import type { ReactNode } from 'react';
import type { Page } from '@/api/types';
import { EmptyState, ErrorState, LoadingState } from './States';
import { Pagination } from './Pagination';

export interface Column<T> {
  key: string;
  header: string;
  render: (row: T) => ReactNode;
  align?: 'left' | 'right';
  width?: string;
  /** Hide on narrow screens. */
  secondary?: boolean;
}

/**
 * Generic, server-paginated table. While a new page loads, the previous rows
 * stay visible at reduced opacity (no layout jump).
 */
export function DataTable<T>({
  columns, page, isLoading, isFetching, error, onRetry, getRowKey, onRowOpen, rowLabel, emptyTitle = 'Nothing here',
  emptyMessage, onPageChange, caption,
}: {
  columns: Column<T>[];
  page: Page<T> | undefined;
  isLoading: boolean;
  isFetching?: boolean;
  error?: unknown;
  onRetry?: () => void;
  getRowKey: (row: T) => string;
  onRowOpen?: (row: T) => void;
  rowLabel?: (row: T) => string;
  emptyTitle?: string;
  emptyMessage?: string;
  onPageChange?: (page: number) => void;
  caption: string;
}) {
  if (error) return <ErrorState error={error} onRetry={onRetry} />;
  if (isLoading || !page) return <LoadingState />;
  if (page.items.length === 0) return <EmptyState title={emptyTitle} message={emptyMessage} />;

  return (
    <div className={`table-wrap ${isFetching ? 'is-refetching' : ''}`}>
      <table className="table">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key} scope="col" style={{ width: c.width }}
                className={[c.align === 'right' ? 'num' : '', c.secondary ? 'secondary' : ''].join(' ')}>
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {page.items.map((row) => (
            <tr
              key={getRowKey(row)}
              className={onRowOpen ? 'is-clickable' : undefined}
              onClick={onRowOpen ? () => onRowOpen(row) : undefined}
              onKeyDown={onRowOpen ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onRowOpen(row); } } : undefined}
              tabIndex={onRowOpen ? 0 : undefined}
              aria-label={onRowOpen && rowLabel ? rowLabel(row) : undefined}
            >
              {columns.map((c) => (
                <td key={c.key} className={[c.align === 'right' ? 'num' : '', c.secondary ? 'secondary' : ''].join(' ')}>
                  {c.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {onPageChange && <Pagination page={page.page} pageSize={page.pageSize} total={page.total} onChange={onPageChange} />}
    </div>
  );
}
