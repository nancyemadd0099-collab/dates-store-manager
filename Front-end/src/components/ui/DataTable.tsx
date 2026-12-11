import type { ReactNode } from 'react';

export interface Column<T> {
  key: string;
  header: string;
  render: (row: T) => ReactNode;
  align?: 'right' | 'left' | 'center';
  className?: string;
  headerClassName?: string;
  /** يخفي العمود في بطاقة الموبايل */
  hideOnCard?: boolean;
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

  // في بطاقة الموبايل: أول عمود = عنوان البطاقة، والعمود اللي من غير عنوان = الأزرار، والباقي تحتها
  const actionCol = columns.find((c) => c.header === '');
  const dataCols = columns.filter((c) => c.header !== '' && !c.hideOnCard);
  const [titleCol, ...restCols] = dataCols;

  return (
    <>
      {/* جدول: الشاشات المتوسطة والكبيرة */}
      <div className="hidden overflow-x-auto md:block">
        <table className="table-base">
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c.key} className={`${alignClass(c.align)} ${c.headerClassName ?? ''}`}>
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i} onClick={() => onRowClick?.(row)} className={onRowClick ? 'cursor-pointer' : ''}>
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

      {/* بطاقات: الموبايل */}
      <div className="space-y-3 p-3 md:hidden">
        {rows.map((row, i) => (
          <div
            key={i}
            role={onRowClick ? 'button' : undefined}
            tabIndex={onRowClick ? 0 : undefined}
            onClick={() => onRowClick?.(row)}
            onKeyDown={(e) => {
              if (onRowClick && (e.key === 'Enter' || e.key === ' ')) {
                e.preventDefault();
                onRowClick(row);
              }
            }}
            style={{ animationDelay: `${Math.min(i, 8) * 40}ms`, animationFillMode: 'backwards' }}
            className={`animate-fade-in rounded-2xl border border-sage-200 bg-white p-4 shadow-sm motion-reduce:animate-none ${
              onRowClick ? 'cursor-pointer transition-transform active:scale-[0.99]' : ''
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">{titleCol?.render(row)}</div>
              {actionCol && <div className="shrink-0">{actionCol.render(row)}</div>}
            </div>
            {restCols.length > 0 && (
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5 border-t border-sage-100 pt-3">
                {restCols.map((c) => (
                  <div key={c.key} className="min-w-0">
                    <dt className="text-[11px] text-sage-500">{c.header}</dt>
                    <dd className="mt-0.5 break-words text-sm text-palm-900">{c.render(row)}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        ))}
      </div>
    </>
  );
}