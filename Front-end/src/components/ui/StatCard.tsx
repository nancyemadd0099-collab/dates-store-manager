import type { LucideIcon } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { formatNumber } from '@/lib/format';
import { useCountUp } from '@/lib/useCountUp';

const TONES = {
  palm: 'bg-gradient-to-br from-palm-500 to-palm-700 text-cream-50 shadow-palm-700/30',
  gold: 'bg-gradient-to-br from-gold-300 to-gold-500 text-palm-950 shadow-gold-500/30',
  red: 'bg-gradient-to-br from-red-400 to-red-600 text-white shadow-red-500/30',
  blue: 'bg-gradient-to-br from-blue-400 to-blue-600 text-white shadow-blue-500/30',
};

export interface StatItem {
  label?: string;
  value: number;
  format?: (n: number) => string;
}

function Counter({ item, large }: { item: StatItem; large: boolean }) {
  const animated = useCountUp(item.value);
  const text = item.format ? item.format(animated) : formatNumber(Math.round(animated));
  return (
    <div>
      <p className={`${large ? 'text-2xl' : 'text-xl'} font-bold tabular-nums text-palm-900`}>{text}</p>
      {item.label && <p className="text-[11px] text-sage-500">{item.label}</p>}
    </div>
  );
}

interface StatCardProps {
  label: string;
  icon: LucideIcon;
  tone?: keyof typeof TONES;
  items: StatItem[];
  sub?: string;
  /** تأخير ظهور الكارت بالميلي ثانية (دخول متتابع) */
  delay?: number;
}

export default function StatCard({ label, icon: Icon, tone = 'palm', items, sub, delay = 0 }: StatCardProps) {
  return (
    <div
      className="animate-fade-in motion-reduce:animate-none"
      style={{ animationDelay: `${delay}ms`, animationFillMode: 'backwards' }}
    >
      <Card hover className="h-full p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm text-sage-600">{label}</p>
            <div className="mt-2 flex flex-wrap items-end gap-x-6 gap-y-2">
              {items.map((item, i) => (
                <Counter key={i} item={item} large={items.length === 1} />
              ))}
            </div>
            {sub && <p className="mt-2 text-xs text-sage-500">{sub}</p>}
          </div>
          <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl shadow-lg ${TONES[tone]}`}>
            <Icon className="h-5 w-5" />
          </div>
        </div>
      </Card>
    </div>
  );
}