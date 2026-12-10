import { CheckCircle2, Circle } from 'lucide-react';
import { PASSWORD_MIN, passwordChecks } from '@/lib/password';

/** شروط كلمة المرور بعلامات ✓ بتتحدّث وإنت بتكتب */
export default function PasswordChecklist({ value }: { value: string }) {
  const c = passwordChecks(value);
  const items = [
    { ok: c.length, label: `${PASSWORD_MIN} خانات على الأقل` },
    { ok: c.letters, label: 'حروف' },
    { ok: c.digits, label: 'أرقام' },
  ];
  return (
    <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs" aria-label="شروط كلمة المرور">
      {items.map((i) => (
        <li key={i.label} className={`flex items-center gap-1 ${i.ok ? 'text-palm-700' : 'text-sage-500'}`}>
          {i.ok ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Circle className="h-3.5 w-3.5" />}
          {i.label}
        </li>
      ))}
    </ul>
  );
}
