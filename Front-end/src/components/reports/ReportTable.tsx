import Badge from '@/components/ui/Badge';
import { formatDate, formatNumber, formatPercent, num } from '@/lib/format';
import type { ReportColumn, ReportData, ReportRow } from '@/types';

const fixed2 = (v: string | number) =>
  num(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

type Cell = ReportRow[string];

/** تنسيق الخلية حسب نوع العمود اللي السيرفر حدده */
function formatCell(value: Cell, kind: ReportColumn['kind']): string {
  if (value === null || value === undefined || value === '') return '—';
  if (kind === 'text') return String(value);
  if (kind === 'date') return formatDate(String(value));
  if (typeof value === 'string' && Number.isNaN(Number(value))) return value; // زي كلمة "الإجمالي"
  switch (kind) {
    case 'number':
      return formatNumber(value, 4); // سعر الصرف فيه كسور، والأعداد الصحيحة بتفضل زي ما هي
    case 'kg':
      return formatNumber(value, 2);
    case 'money':
      return fixed2(value);
    case 'percent':
      return formatPercent(value);
    default:
      return String(value);
  }
}

function CellView({ col, value }: { col: ReportColumn; value: Cell }) {
  if (col.key === 'alert' && typeof value === 'string') {
    return (
      <Badge tone={value === 'منخفض' ? 'red' : 'palm'} size="sm">
        {value}
      </Badge>
    );
  }
  const text = formatCell(value, col.kind);
  const numeric = col.kind !== 'text' && col.kind !== 'date';
  const negative = numeric && typeof value !== 'undefined' && value !== null && !Number.isNaN(Number(value)) && num(value) < 0;
  // أرقام المستندات والدفعات (REC-2026-0001 / SKRF-2611-01) ما تنكسرش على سطرين في الطباعة
  const isCode = col.kind === 'text' && /^[A-Za-z]{2,6}-[A-Za-z0-9-]+$/.test(text);
  return (
    <span
      dir={isCode ? 'ltr' : undefined}
      className={`${numeric ? 'tabular-nums' : ''} ${isCode ? 'inline-block whitespace-nowrap' : ''} ${negative ? 'font-semibold text-red-600' : ''}`}
    >
      {text}
    </span>
  );
}

export default function ReportTable({ data, dimmed = false }: { data: ReportData; dimmed?: boolean }) {
  const { columns, rows, totals } = data;

  return (
    <div
      className={`report-print max-h-[70vh] overflow-auto transition-opacity print:max-h-none print:overflow-visible ${dimmed ? 'opacity-60' : ''}`}
    >
      {/* رأس الجدول ثابت وإنت بتعمل scroll */}
      <table className="table-base [&_th]:sticky [&_th]:top-0 [&_th]:z-10 [&_th]:!bg-sage-50 print:[&_th]:static">
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key} className="whitespace-nowrap">
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {columns.map((c) => (
                <td key={c.key} className="whitespace-nowrap">
                  <CellView col={c} value={row[c.key]} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {totals && (
          <tfoot className="bg-sage-50 font-bold">
            <tr>
              {columns.map((c) => (
                <td key={c.key} className="whitespace-nowrap border-t-2 border-sage-300 px-4 py-3 text-palm-900">
                  <CellView col={c} value={totals[c.key]} />
                </td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}