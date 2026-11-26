import type { ReactNode } from 'react';

interface BadgeProps {
  children: ReactNode;
  tone?: 'palm' | 'gold' | 'olive' | 'red' | 'gray' | 'blue' | 'amber';
  size?: 'sm' | 'md';
  icon?: ReactNode;
}

const tones: Record<string, string> = {
  palm: 'bg-palm-100 text-palm-800 border border-palm-200',
  gold: 'bg-gold-100 text-gold-800 border border-gold-200',
  olive: 'bg-olive-100 text-olive-800 border border-olive-200',
  red: 'bg-red-100 text-red-700 border border-red-200',
  gray: 'bg-sage-100 text-sage-700 border border-sage-200',
  blue: 'bg-blue-100 text-blue-700 border border-blue-200',
  amber: 'bg-amber-100 text-amber-800 border border-amber-200',
};

export default function Badge({ children, tone = 'gray', size = 'md', icon }: BadgeProps) {
  return (
    <span className={`badge ${tones[tone]} ${size === 'sm' ? 'px-2 py-0.5 text-[11px]' : ''}`}>
      {icon}
      {children}
    </span>
  );
}
