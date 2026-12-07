import Badge from '@/components/ui/Badge';

/** شارات الحالة العامة: مدفوعة/جزئية/غير مدفوعة، نشط/موقوف، إلخ */
const STATUS_CONFIG: Record<string, { label: string; tone: 'palm' | 'gold' | 'red' | 'sage' }> = {
  paid: { label: 'مدفوعة', tone: 'palm' },
  partial: { label: 'جزئية', tone: 'gold' },
  unpaid: { label: 'غير مدفوعة', tone: 'red' },
  active: { label: 'نشط', tone: 'palm' },
  suspended: { label: 'موقوف', tone: 'gold' },
  archived: { label: 'مؤرشف', tone: 'sage' },
};

export function StatusBadge({ status }: { status: string }) {
  const cfg = STATUS_CONFIG[status] ?? { label: status, tone: 'sage' as const };
  return <Badge tone={cfg.tone}>{cfg.label}</Badge>;
}
