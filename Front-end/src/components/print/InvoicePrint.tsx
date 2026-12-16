import { createPortal } from 'react-dom';
import type { ReactNode } from 'react';
import { useSettingsQuery } from '@/api/hooks';
import BrandImage from '@/components/ui/BrandImage';
import { BRAND } from '@/config/brand';
import { mediaPath } from '@/lib/media';
import { formatDate, todayISO } from '@/lib/format';

interface InvoicePrintProps {
  /** فاتورة عميل / فاتورة مورد */
  title: string;
  reference: string;
  date: string;
  /** بيانات الطرف (الاسم، المرجع...) */
  meta: [string, string][];
  columns: string[];
  rows: ReactNode[][];
  totals: ReactNode[];
  /** ملخص تحت الجدول (المدفوع/الباقي مثلًا) */
  summary?: [string, string][];
  notes?: string | null;
  signatures: [string, string];
}

/** نسخة الورق: مخفية على الشاشة، وبتتحط في body عشان تطبع لوحدها */
export default function InvoicePrint({
  title,
  reference,
  date,
  meta,
  columns,
  rows,
  totals,
  summary,
  notes,
  signatures,
}: InvoicePrintProps) {
  const settingsQ = useSettingsQuery();
  const facilityName = settingsQ.data?.facility_name || BRAND.name;
  const logo = mediaPath(settingsQ.data?.logo);

  return createPortal(
    <div className="invoice-print-root hidden" dir="rtl">
      <div className="print-header">
        <div className="print-header-row">
          <div className="print-brand">
            <BrandImage uploaded={logo} className="print-logo" />
            <div>
              <div className="print-facility">{facilityName}</div>
              <div className="print-sub">{BRAND.tagline}</div>
            </div>
          </div>
          <div className="print-meta">
            <div>رقم الفاتورة: <span dir="ltr">{reference}</span></div>
            <div>التاريخ: {formatDate(date)}</div>
            <div>تاريخ الطباعة: {formatDate(todayISO())}</div>
          </div>
        </div>
        <h1 className="print-title">{title}</h1>
      </div>

      <div className="invoice-meta">
        {meta.map(([k, v]) => (
          <div key={k}>
            <span className="invoice-meta-k">{k}:</span> <span className="invoice-meta-v">{v}</span>
          </div>
        ))}
      </div>

      <table className="invoice-table">
        <thead>
          <tr>
            {columns.map((c, i) => (
              <th key={i}>{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, ri) => (
            <tr key={ri}>
              {r.map((c, ci) => (
                <td key={ci}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            {totals.map((c, i) => (
              <td key={i}>{c}</td>
            ))}
          </tr>
        </tfoot>
      </table>

      {summary && summary.length > 0 && (
        <div className="invoice-summary">
          {summary.map(([k, v]) => (
            <div key={k}>
              <span>{k}</span>
              <strong>{v}</strong>
            </div>
          ))}
        </div>
      )}

      {notes && <div className="invoice-notes">ملاحظات: {notes}</div>}

      <div className="print-footer invoice-sign">
        <div>{signatures[0]}: ____________________</div>
        <div>{signatures[1]}: ____________________</div>
      </div>
    </div>,
    document.body,
  );
}
