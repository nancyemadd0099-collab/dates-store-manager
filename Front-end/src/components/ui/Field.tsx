import type { InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from 'react';

// قايمة الاختيار الموحّدة (موبايل + كمبيوتر) موجودة في SelectMenu.tsx
export { Select } from './SelectMenu';

interface FieldProps {
  label?: string;
  error?: string;
  hint?: string;
  required?: boolean;
  children: ReactNode;
}

export function Field({ label, error, hint, required, children }: FieldProps) {
  return (
    <div>
      {label && (
        <label className="label">
          {label}
          {required && <span className="mr-0.5 text-red-500">*</span>}
        </label>
      )}
      {children}
      {error ? (
        <p className="mt-1 text-xs font-medium text-red-600">{error}</p>
      ) : hint ? (
        <p className="mt-1 text-xs text-sage-500">{hint}</p>
      ) : null}
    </div>
  );
}

interface TextInputProps extends InputHTMLAttributes<HTMLInputElement> {
  icon?: ReactNode;
}

export function TextInput({ icon, className = '', ...rest }: TextInputProps) {
  if (icon) {
    return (
      <div className="relative">
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sage-400">{icon}</span>
        <input className={`input pr-10 ${className}`} {...rest} />
      </div>
    );
  }
  return <input className={`input ${className}`} {...rest} />;
}

export function Textarea({ className = '', ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={`input min-h-[80px] resize-y ${className}`} {...rest} />;
}

export function Checkbox({ label, checked, onChange, ...rest }: { label: string; checked: boolean; onChange: (v: boolean) => void } & Omit<InputHTMLAttributes<HTMLInputElement>, 'checked' | 'onChange'>) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-2 select-none">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 rounded border-sage-300 text-palm-600 focus:ring-palm-500/30"
        {...rest}
      />
      <span className="text-sm text-palm-800">{label}</span>
    </label>
  );
}