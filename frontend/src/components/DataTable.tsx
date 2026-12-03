import type { KeyboardEvent, ReactNode } from 'react';

export interface Column<T> {
  key: string;
  header: ReactNode;
  render: (row: T) => ReactNode;
  align?: 'left' | 'right';
}

export interface DataTableProps<T> {
  columns: Column<T>[];
  rows: T[] | null;
  rowKey: (row: T) => string;
  label: string;
  loading?: boolean;
  emptyMessage?: ReactNode;
  onRowClick?: (row: T) => void;
  rowClassName?: (row: T) => string | undefined;
}

const SKELETON_ROWS = 5;

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  label,
  loading = false,
  emptyMessage = 'Nothing to show.',
  onRowClick,
  rowClassName,
}: DataTableProps<T>) {
  const cellClass = (col: Column<T>) => (col.align === 'right' ? 'num align-right' : undefined);

  let body: ReactNode;
  if (loading) {
    body = Array.from({ length: SKELETON_ROWS }, (_, i) => (
      <tr key={i} data-testid="skeleton-row" aria-hidden="true">
        {columns.map((col) => (
          <td key={col.key}>
            <div className="skeleton" style={{ height: 14 }} />
          </td>
        ))}
      </tr>
    ));
  } else if (!rows || rows.length === 0) {
    body = (
      <tr>
        <td colSpan={columns.length} className="table-empty">
          {emptyMessage}
        </td>
      </tr>
    );
  } else {
    body = rows.map((row) => {
      const extra = rowClassName?.(row);
      const clickable = onRowClick
        ? {
            tabIndex: 0,
            onClick: () => onRowClick(row),
            onKeyDown: (e: KeyboardEvent) => {
              if (e.key === 'Enter') onRowClick(row);
            },
          }
        : {};
      return (
        <tr
          key={rowKey(row)}
          className={[onRowClick ? 'row-clickable' : '', extra ?? ''].join(' ').trim() || undefined}
          {...clickable}
        >
          {columns.map((col) => (
            <td key={col.key} className={cellClass(col)}>
              {col.render(row)}
            </td>
          ))}
        </tr>
      );
    });
  }

  return (
    <div className="card table-wrap">
      <table className="table" aria-label={label} aria-busy={loading || undefined}>
        <thead>
          <tr>
            {columns.map((col) => (
              <th key={col.key} scope="col" className={cellClass(col)}>
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{body}</tbody>
      </table>
    </div>
  );
}
