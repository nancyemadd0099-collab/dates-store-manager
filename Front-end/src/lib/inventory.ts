import { useStore } from '@/store/StoreContext';
import { VARIETY_BY_ID, SUPPLIER_BY_ID, USER_BY_ID } from '@/data/mockData';
import type { Movement } from '@/types';

export interface DateRange {
  from: string;
  to: string;
}

export function useInventory() {
  const store = useStore();
  return store;
}

// Current available balance per variety (kg), computed from confirmed movements only.
export function computeVarietyBalances(movements: Movement[]) {
  const balances = new Map<string, number>();
  for (const m of movements) {
    if (m.status !== 'confirmed') continue;
    const cur = balances.get(m.varietyId) ?? 0;
    // lossAdjustmentKg is positive for losses (subtract), negative for corrections (+)
    const delta = m.incomingKg - m.outgoingKg - m.lossAdjustmentKg;
    balances.set(m.varietyId, cur + delta);
  }
  return balances;
}

// Per-batch balance: received - issued - loss/adjustment
export function computeBatchBalances(movements: Movement[]) {
  const balances = new Map<string, number>();
  const received = new Map<string, number>();
  for (const m of movements) {
    if (m.status !== 'confirmed' || !m.batchCode) continue;
    const cur = balances.get(m.batchCode) ?? 0;
    const rcur = received.get(m.batchCode) ?? 0;
    const delta = m.incomingKg - m.outgoingKg - m.lossAdjustmentKg;
    balances.set(m.batchCode, cur + delta);
    received.set(m.batchCode, rcur + m.incomingKg);
  }
  return { balances, received };
}

export function inRange(date: string, range?: DateRange) {
  if (!range) return true;
  return date >= range.from && date <= range.to;
}

export function totalsForRange(movements: Movement[], range?: DateRange) {
  let incoming = 0, outgoing = 0, loss = 0;
  for (const m of movements) {
    if (m.status !== 'confirmed') continue;
    if (!inRange(m.date, range)) continue;
    incoming += m.incomingKg;
    outgoing += m.outgoingKg;
    loss += m.lossAdjustmentKg;
  }
  return { incoming, outgoing, loss };
}

export function formatKg(n: number): string {
  const v = Math.round(n * 10) / 10;
  return v.toLocaleString('en-US', { maximumFractionDigits: 1 });
}

export function formatDate(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleDateString('ar-SA-u-ca-gregory', { year: 'numeric', month: 'long', day: 'numeric' });
  } catch {
    return iso;
  }
}

export function formatDateShort(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleDateString('en-GB');
  } catch {
    return iso;
  }
}

export function formatDateTime(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString('ar-SA-u-ca-gregory', {
      year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function varietyName(id: string): string {
  return VARIETY_BY_ID.get(id)?.name ?? '—';
}
export function supplierName(id: string): string {
  return SUPPLIER_BY_ID.get(id)?.name ?? '—';
}
export function userName(id: string): string {
  return USER_BY_ID.get(id)?.displayName ?? '—';
}
export function userInitials(id: string): string {
  const n = USER_BY_ID.get(id)?.displayName ?? '?';
  return n.charAt(0);
}

// Movement type labels
export const MOVEMENT_TYPE_LABEL: Record<string, string> = {
  receipt: 'وارد',
  issue: 'صادر',
  loss: 'فاقد / تالف',
  return: 'مرتجع',
  adjustment: 'تسوية',
};

export const STATUS_LABEL: Record<string, string> = {
  draft: 'مسودة',
  confirmed: 'مؤكد',
  cancelled: 'ملغى',
};

export const LOSS_KIND_LABEL: Record<string, string> = {
  damaged: 'تالف',
  missing: 'مفقود',
  spoilage: 'فساد',
  supplier_return: 'مرتجع مورّد',
  customer_return: 'مرتجع عميل',
  correction: 'تصحيح',
};

export const DEST_TYPE_LABEL: Record<string, string> = {
  customer: 'عميل',
  company: 'شركة',
  transfer: 'تحويل',
  other: 'أخرى',
};

export const SUPPLIER_TYPE_LABEL: Record<string, string> = {
  company: 'شركة',
  farmer: 'مزارع',
  other: 'أخرى',
};

export const ROLE_LABEL: Record<string, string> = {
  administrator: 'مدير النظام',
  warehouse_manager: 'مدير المخزن',
};

export function genReference(prefix: string, year: number, seq: number): string {
  return `${prefix}-${year}-${String(seq).padStart(4, '0')}`;
}

// Chart helpers: build per-day incoming/outgoing series
export function buildTimeSeries(movements: Movement[], range: DateRange) {
  const days: string[] = [];
  const from = new Date(range.from);
  const to = new Date(range.to);
  for (let d = new Date(from); d <= to; d.setDate(d.getDate() + 1)) {
    days.push(d.toISOString().slice(0, 10));
  }
  const incoming = new Map<string, number>();
  const outgoing = new Map<string, number>();
  const loss = new Map<string, number>();
  for (const m of movements) {
    if (m.status !== 'confirmed') continue;
    if (!days.includes(m.date)) continue;
    incoming.set(m.date, (incoming.get(m.date) ?? 0) + m.incomingKg);
    outgoing.set(m.date, (outgoing.get(m.date) ?? 0) + m.outgoingKg);
    loss.set(m.date, (loss.get(m.date) ?? 0) + m.lossAdjustmentKg);
  }
  return days.map((d) => ({
    date: d,
    incoming: incoming.get(d) ?? 0,
    outgoing: outgoing.get(d) ?? 0,
    loss: loss.get(d) ?? 0,
  }));
}
