import Badge from '@/components/ui/Badge';
import { STATUS_LABEL } from '@/lib/inventory';

export function StatusBadge({ status }: { status: string }) {
  const tone = status === 'confirmed' ? 'palm' : status === 'draft' ? 'gold' : 'red';
  return <Badge tone={tone as 'palm' | 'gold' | 'red'}>{STATUS_LABEL[status] ?? status}</Badge>;
}
