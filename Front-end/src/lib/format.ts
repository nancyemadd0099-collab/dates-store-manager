// أدوات التنسيق: أرقام لاتينية، تاريخ DD/MM/YYYY، فلوس بالجنيه أو الريال.

export function num(v: string | number | null | undefined): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

export function formatNumber(v: string | number | null | undefined, digits = 0): string {
  return num(v).toLocaleString('en-US', { maximumFractionDigits: digits });
}

export function formatMoney(
  v: string | number | null | undefined,
  currency: 'EGP' | 'SAR' = 'EGP',
): string {
  const text = num(v).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${text} ${currency === 'EGP' ? 'جنيه' : 'ريال'}`;
}

export function formatKg(v: string | number | null | undefined): string {
  return `${formatNumber(v, 2)} كجم`;
}

export function formatPercent(v: string | number | null | undefined): string {
  if (v === null || v === undefined || v === '') return '—';
  return `${num(v).toLocaleString('en-US', { maximumFractionDigits: 2 })}%`;
}

/** تاريخ (YYYY-MM-DD) ← DD/MM/YYYY من غير مشاكل المنطقة الزمنية */
export function formatDate(iso?: string | null): string {
  if (!iso) return '—';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
}

/** تاريخ ووقت بتوقيت القاهرة */
export function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-GB', {
    timeZone: 'Africa/Cairo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** تاريخ النهارده (YYYY-MM-DD) بالتوقيت المحلي، مش UTC */
export function todayISO(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// ---------------------------------------------------------------- أسماء عربية للقيم
export const SUPPLIER_TYPE_LABEL: Record<string, string> = {
  company: 'شركة',
  farm: 'مزرعة',
  individual: 'فرد',
};

export const PAYMENT_METHOD_LABEL: Record<string, string> = {
  cash: 'نقدي',
  bank_transfer: 'تحويل بنكي',
  cheque: 'شيك',
  other: 'أخرى',
};

export const VARIETY_STATUS_LABEL: Record<string, string> = {
  active: 'نشط',
  suspended: 'موقوف',
  archived: 'مؤرشف',
};

export const MOVEMENT_TYPE_LABEL: Record<string, string> = {
  receipt: 'وارد',
  issue: 'صادر',
  conversion: 'تحويل',
};

export const INVOICE_STATUS_LABEL: Record<string, string> = {
  unpaid: 'غير مدفوعة',
  partial: 'مدفوعة جزئيًا',
  paid: 'مدفوعة',
};
