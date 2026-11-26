import type { ReactNode } from 'react';

export interface Column<T> {
  key: string;
  header: string;
  render: (row: T) => ReactNode;
  align?: 'right' | 'left' | 'center';
  className?: string;
  headerClassName?: string;
}

interface DataTableProps<T> {
  columns: Column<T>[];
  rows: T[];
  onRowClick?: (row: T) => void;
  emptyState?: ReactNode;
  dense?: boolean;
}

export default function DataTable<T>({ columns, rows, onRowClick, emptyState, dense }: DataTableProps<T>) {
  if (rows.length === 0 && emptyState) {
    return <div className="py-10">{emptyState}</div>;
  }

  const alignClass = (a?: string) => (a === 'center' ? 'text-center' : a === 'left' ? 'text-left' : 'text-right');

  return (
    <div className="overflow-x-auto">
      <table className="table-base">
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key} className={`${alignClass(c.align)} ${c.headerClassName ?? ''}`}>{c.header}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr
              key={i}
              onClick={() => onRowClick?.(row)}
              className={onRowClick ? 'cursor-pointer' : ''}
            >
              {columns.map((c) => (
                <td key={c.key} className={`${alignClass(c.align)} ${dense ? 'py-2.5' : ''} ${c.className ?? ''}`}>
                  {c.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
