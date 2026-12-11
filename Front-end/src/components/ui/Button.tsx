import type { ButtonHTMLAttributes, ReactNode } from 'react';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'gold';
type Size = 'sm' | 'md' | 'lg';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  icon?: ReactNode;
  iconRight?: ReactNode;
  loading?: boolean;
}

// enabled: بيمنع حركة "الطلوع لفوق" على الزرار المعطّل
const variants: Record<Variant, string> = {
  primary:
    'bg-gradient-to-b from-palm-600 to-palm-700 text-cream-50 shadow-md shadow-palm-900/25 hover:from-palm-500 hover:to-palm-600 hover:shadow-lg enabled:hover:-translate-y-0.5 enabled:active:translate-y-0 active:scale-[0.97]',
  secondary:
    'bg-white text-palm-800 border border-sage-200 hover:bg-sage-50 hover:border-sage-300 enabled:hover:-translate-y-0.5 enabled:active:translate-y-0 active:scale-[0.97]',
  ghost: 'text-palm-700 hover:bg-sage-100 active:scale-[0.97]',
  danger:
    'bg-gradient-to-b from-red-500 to-red-600 text-white shadow-md shadow-red-600/25 hover:from-red-400 hover:to-red-500 enabled:hover:-translate-y-0.5 enabled:active:translate-y-0 active:scale-[0.97]',
  gold:
    'bg-gradient-to-b from-gold-400 to-gold-500 text-palm-950 shadow-md shadow-gold-500/30 hover:from-gold-300 hover:to-gold-400 enabled:hover:-translate-y-0.5 enabled:active:translate-y-0 active:scale-[0.97]',
};

const sizes: Record<Size, string> = {
  sm: 'px-3 py-1.5 text-xs',
  md: 'px-4 py-2.5 text-sm',
  lg: 'px-5 py-3 text-base',
};

export default function Button({
  variant = 'primary',
  size = 'md',
  icon,
  iconRight,
  loading = false,
  disabled,
  children,
  className = '',
  ...rest
}: ButtonProps) {
  return (
    <button
      className={`btn ${variants[variant]} ${sizes[size]} ${className}`}
      disabled={disabled || loading}
      {...rest}
    >
      {loading ? (
        <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
        </svg>
      ) : icon}
      {children}
      {iconRight}
    </button>
  );
}