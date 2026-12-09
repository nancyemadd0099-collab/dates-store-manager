import { formatNumber } from '@/lib/format';

/** رقم بالإشارة: أخضر للزيادة وأحمر للنقص */
export default function Signed({ value }: { value: number }) {
  if (!value) return <span className="text-sage-400">—</span>;
  return (
    <span dir="ltr" className={`inline-block font-semibold tabular-nums ${value > 0 ? 'text-palm-700' : 'text-red-600'}`}>
      {value > 0 ? `+${formatNumber(value)}` : formatNumber(value)}
    </span>
  );
}