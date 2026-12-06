/** أدوات التنسيق — أرقام لاتينية en-US وخط جدولي tabular-nums */

/** تنسيق رقم (كمية) */
export function formatNumber(n: number, fractionDigits = 0): string {
  if (!Number.isFinite(n)) return "0";
  return n.toLocaleString("en-US", {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  });
}

/** وزن بالكيلو (كراتين 3.5 كجم) */
export function formatKg(n: number): string {
  return formatNumber(n, 1);
}

/** مبلغ بالجنيه المصري: 1,234.50 جنيه */
export function formatEgp(n: number): string {
  return `${formatNumber(n, 2)} جنيه`;
}

/** مبلغ بالريال السعودي: 1,234.50 ريال */
export function formatSar(n: number): string {
  return `${formatNumber(n, 2)} ريال`;
}

/** نسبة مئوية: 12.5% */
export function formatPercent(n: number): string {
  return `${formatNumber(n, 1)}%`;
}

/** تاريخ DD/MM/YYYY */
export function formatDate(iso: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  return `${day}/${month}/${d.getFullYear()}`;
}

/** تاريخ ووقت DD/MM/YYYY HH:MM */
export function formatDateTime(iso: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const hours = String(d.getHours()).padStart(2, "0");
  const minutes = String(d.getMinutes()).padStart(2, "0");
  return `${formatDate(iso)} ${hours}:${minutes}`;
}

/** قواعد العمل: الماستر = 4 كراتين، الكرتونة الكبيرة = 3.5 كجم */
export const CARTONS_PER_MASTER = 4;
export const BIG_CARTON_KG = 3.5;

/** كراتين من الماستر */
export function mastersToCartons(masters: number): number {
  return masters * CARTONS_PER_MASTER;
}

/** وزن الكراتين الكبيرة بالكيلو */
export function cartonsToKg(cartons: number): number {
  return cartons * BIG_CARTON_KG;
}

/** كراتين صغيرة ناتجة من فتح كراتين كبيرة: floor(big × 3.5) */
export function smallCartonsFromConversion(bigCartons: number): number {
  return Math.floor(bigCartons * BIG_CARTON_KG);
}

/** سعر الصرف: تحويل من الريال للجنيه */
export function sarToEgp(sar: number, exchangeRate: number): number {
  return sar * exchangeRate;
}
