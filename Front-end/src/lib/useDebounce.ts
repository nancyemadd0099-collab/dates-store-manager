import { useEffect, useState } from 'react';

/** بيأخّر القيمة شوية: البحث بيتبعت للسيرفر بعد ما تقفي عن الكتابة، مش مع كل حرف */
export function useDebounce<T>(value: T, delay = 350): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return debounced;
}