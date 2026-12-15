import {
  Children,
  Fragment,
  isValidElement,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ReactNode,
  type SelectHTMLAttributes,
} from 'react';
import { createPortal } from 'react-dom';
import { Check, Search } from 'lucide-react';

/**
 * قايمة اختيار موحّدة لكل السيستم (بديل <select> العادي):
 * - نفس شكل الحقول (.input) ونفس الواجهة القديمة: <Select value onChange>{<option/>}</Select>
 * - على الموبايل: بتتفتح كشيت من تحت الشاشة وبعناصر كبيرة سهلة اللمس
 * - على الكمبيوتر: قايمة منسدلة تحت الحقل (أو فوقه لو مفيش مكان)
 * - بتقفل لوحدها لما تضغط بره، أو Esc، أو تختار عنصر
 * - لو العناصر أكتر من 8: بيظهر مربع بحث
 */

interface Opt {
  value: string;
  label: string;
  disabled: boolean;
}

function nodeText(n: ReactNode): string {
  if (n === null || n === undefined || typeof n === 'boolean') return '';
  if (typeof n === 'string' || typeof n === 'number') return String(n);
  if (Array.isArray(n)) return n.map(nodeText).join('');
  if (isValidElement(n)) return nodeText((n.props as { children?: ReactNode }).children);
  return '';
}

function collectOptions(children: ReactNode, out: Opt[]) {
  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return;
    const props = child.props as { value?: string | number; disabled?: boolean; children?: ReactNode };
    if (child.type === 'option') {
      const label = nodeText(props.children);
      out.push({ value: String(props.value ?? label), label, disabled: !!props.disabled });
    } else if (child.type === Fragment || child.type === 'optgroup') {
      collectOptions(props.children, out);
    }
  });
}

// كلاسات العرض (w-48 مثلًا) بتروح على الغلاف، والباقي على الزرار نفسه
const WIDTH_RE = /(?:^|\s)((?:[a-z0-9]+:)*(?:w|min-w|max-w)-\S+)/g;

interface Pos {
  left: number;
  width: number;
  top?: number;
  bottom?: number;
  maxHeight: number;
}

const SEARCH_THRESHOLD = 8;

export function Select({
  className = '',
  children,
  value,
  onChange,
  disabled,
  name,
  id,
  'aria-label': ariaLabel,
}: SelectHTMLAttributes<HTMLSelectElement>) {
  const listId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const [open, setOpen] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [pos, setPos] = useState<Pos | null>(null);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const chooseRef = useRef<(o: Opt) => void>(() => {});

  const options = useMemo(() => {
    const out: Opt[] = [];
    collectOptions(children, out);
    return out;
  }, [children]);

  const cur = value === undefined || value === null ? '' : String(value);
  const selected = options.find((o) => o.value === cur);
  const showSearch = options.length > SEARCH_THRESHOLD;
  const visible = useMemo(() => {
    const q = query.trim();
    return q ? options.filter((o) => o.label.includes(q)) : options;
  }, [options, query]);

  const outer = [...className.matchAll(WIDTH_RE)].map((m) => m[1]).join(' ');
  const inner = className.replace(WIDTH_RE, ' ').trim();

  function openMenu() {
    if (disabled || !triggerRef.current) return;
    const r = triggerRef.current.getBoundingClientRect();
    const below = window.innerHeight - r.bottom - 12;
    const above = r.top - 12;
    const up = below < 200 && above > below;
    setPos({
      left: r.left,
      width: r.width,
      top: up ? undefined : r.bottom + 4,
      bottom: up ? window.innerHeight - r.top + 4 : undefined,
      maxHeight: Math.max(160, Math.min(320, up ? above : below)),
    });
    setSheet(window.matchMedia('(max-width: 639px)').matches);
    setQuery('');
    setActive(Math.max(0, options.findIndex((o) => o.value === cur)));
    setOpen(true);
  }

  function close(refocus = true) {
    setOpen(false);
    if (refocus) triggerRef.current?.focus();
  }

  function choose(o: Opt) {
    if (o.disabled) return;
    close();
    if (o.value !== cur && onChange) {
      const target = { value: o.value, name: name ?? '' };
      onChange({ target, currentTarget: target } as unknown as ChangeEvent<HTMLSelectElement>);
    }
  }

  chooseRef.current = choose; // دايمًا آخر نسخة (علشان onChange ما يبقاش قديم)

  // الإغلاق التلقائي + لوحة المفاتيح
  useEffect(() => {
    if (!open) return;

    const onPointerDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (popupRef.current?.contains(t) || triggerRef.current?.contains(t)) return;
      setOpen(false); // ضغط بره القايمة
      // الضغطة دي تقفل القايمة بس: بنمنع الـ click اللي بعدها من إنه يوصل للي ورا (زي خلفية النافذة فتتقفل)
      const swallow = (ev: Event) => {
        ev.stopPropagation();
        ev.preventDefault();
      };
      document.addEventListener('click', swallow, { capture: true, once: true });
      window.setTimeout(() => document.removeEventListener('click', swallow, true), 400);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation(); // علشان النافذة اللي فيها القايمة ما تتقفلش
        close();
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        setActive((a) => {
          const n = visible.length;
          if (n === 0) return 0;
          return e.key === 'ArrowDown' ? (a + 1) % n : (a - 1 + n) % n;
        });
      } else if (e.key === 'Enter') {
        const o = visible[active];
        if (o) {
          e.preventDefault();
          e.stopPropagation();
          chooseRef.current(o);
        }
      } else if (e.key === 'Tab') {
        setOpen(false);
      }
    };
    const onScroll = (e: Event) => {
      if (popupRef.current?.contains(e.target as Node)) return;
      if (!sheet) setOpen(false);
    };
    const onResize = () => setOpen(false);

    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onResize);
    };
  }, [open, sheet, visible, active]);

  // مربع البحث: فوكس تلقائي على الكمبيوتر بس (على الموبايل بيفتح الكيبورد ويضيّق القايمة)
  useEffect(() => {
    if (open && showSearch && !sheet) searchRef.current?.focus();
  }, [open, showSearch, sheet]);

  // العنصر النشط يفضل ظاهر
  useEffect(() => {
    if (!open) return;
    popupRef.current?.querySelector(`[data-idx="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [open, active]);

  const list = (
    <>
      {showSearch && (
        <div className="shrink-0 border-b border-sage-100 p-2">
          <div className="relative">
            <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-sage-400" />
            <input
              ref={searchRef}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
              }}
              placeholder="بحث…"
              className="input !rounded-lg !py-2 pr-9 text-base sm:text-sm"
            />
          </div>
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1.5" role="presentation">
        {visible.length === 0 ? (
          <p className="px-3 py-6 text-center text-sm text-sage-500">لا توجد نتائج</p>
        ) : (
          visible.map((o, i) => {
            const isSel = o.value === cur;
            return (
              <div
                key={`${o.value}-${i}`}
                role="option"
                aria-selected={isSel}
                aria-disabled={o.disabled || undefined}
                data-idx={i}
                onClick={() => choose(o)}
                onMouseEnter={() => setActive(i)}
                className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3 text-sm ${
                  sheet ? 'min-h-[48px] py-3 text-base' : 'py-2.5'
                } ${o.disabled ? 'cursor-not-allowed opacity-40' : ''} ${
                  isSel ? 'bg-palm-50 font-semibold text-palm-900' : 'text-palm-800'
                } ${i === active && !isSel ? 'bg-sage-100' : ''}`}
              >
                <span className="min-w-0 break-words">{o.label || '—'}</span>
                {isSel && <Check className="h-4 w-4 shrink-0 text-palm-600" />}
              </div>
            );
          })
        )}
      </div>
    </>
  );

  return (
    <div className={`relative ${outer}`}>
      <button
        ref={triggerRef}
        type="button"
        id={id}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => (open ? close(false) : openMenu())}
        onKeyDown={(e) => {
          if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
            e.preventDefault();
            openMenu();
          }
        }}
        className={`input select block text-right ${open ? '!border-palm-500 !ring-4 !ring-palm-500/15' : ''} ${inner}`}
      >
        {selected?.label || <span className="text-sage-400">—</span>}
      </button>

      {open &&
        pos &&
        createPortal(
          sheet ? (
            <div className="fixed inset-0 z-[100]" onClick={(e) => e.stopPropagation()}>
              <div className="absolute inset-0 animate-fade-in bg-palm-950/40" />
              <div
                ref={popupRef}
                id={listId}
                role="listbox"
                className="sheet-up absolute inset-x-0 bottom-0 flex max-h-[75vh] max-h-[75dvh] flex-col overflow-hidden rounded-t-2xl bg-white pb-[env(safe-area-inset-bottom)] shadow-2xl"
              >
                <div className="flex shrink-0 justify-center py-2" aria-hidden="true">
                  <span className="h-1.5 w-10 rounded-full bg-sage-200" />
                </div>
                {list}
              </div>
            </div>
          ) : (
            <div
              ref={popupRef}
              id={listId}
              role="listbox"
              onClick={(e) => e.stopPropagation()}
              style={{
                position: 'fixed',
                left: pos.left,
                width: pos.width,
                top: pos.top,
                bottom: pos.bottom,
                maxHeight: pos.maxHeight,
              }}
              className="z-[100] flex animate-fade-in flex-col overflow-hidden rounded-xl border border-sage-200 bg-white shadow-xl"
            >
              {list}
            </div>
          ),
          document.body
        )}
    </div>
  );
}