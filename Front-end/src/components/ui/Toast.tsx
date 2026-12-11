import { useEffect, useState, type ReactNode } from 'react';
import { CheckCircle2, AlertTriangle, XCircle, Info, X } from 'lucide-react';

export type ToastTone = 'success' | 'error' | 'warning' | 'info';

interface ToastItem {
  id: number;
  tone: ToastTone;
  title: string;
  description?: string;
}

let listeners: ((t: ToastItem) => void)[] = [];
let counter = 0;

// eslint-disable-next-line react-refresh/only-export-components
export function toast(tone: ToastTone, title: string, description?: string) {
  const item: ToastItem = { id: ++counter, tone, title, description };
  listeners.forEach((l) => l(item));
}

const toneConfig: Record<ToastTone, { icon: ReactNode; cls: string }> = {
  success: { icon: <CheckCircle2 className="h-5 w-5 text-palm-600" />, cls: 'border-palm-200 bg-palm-50' },
  error: { icon: <XCircle className="h-5 w-5 text-red-600" />, cls: 'border-red-200 bg-red-50' },
  warning: { icon: <AlertTriangle className="h-5 w-5 text-gold-600" />, cls: 'border-gold-200 bg-gold-50' },
  info: { icon: <Info className="h-5 w-5 text-blue-600" />, cls: 'border-blue-200 bg-blue-50' },
};

export function ToastHost() {
  const [items, setItems] = useState<ToastItem[]>([]);

  useEffect(() => {
    const handler = (t: ToastItem) => {
      setItems((prev) => [...prev, t]);
      setTimeout(() => setItems((prev) => prev.filter((x) => x.id !== t.id)), 4200);
    };
    listeners.push(handler);
    return () => { listeners = listeners.filter((l) => l !== handler); };
  }, []);

  return (
    <div className="fixed bottom-20 left-4 lg:bottom-4 z-[60] flex w-[360px] max-w-[calc(100vw-2rem)] flex-col gap-2">
      {items.map((t) => {
        const cfg = toneConfig[t.tone];
        return (
          <div key={t.id} className={`flex items-start gap-3 rounded-xl border ${cfg.cls} p-3.5 shadow-card-hover animate-pop`}>
            <div className="mt-0.5 shrink-0">{cfg.icon}</div>
            <div className="flex-1">
              <p className="text-sm font-bold text-palm-900">{t.title}</p>
              {t.description && <p className="mt-0.5 text-xs text-palm-700">{t.description}</p>}
            </div>
            <button
              onClick={() => setItems((prev) => prev.filter((x) => x.id !== t.id))}
              className="rounded p-0.5 text-sage-500 hover:bg-white/60"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
