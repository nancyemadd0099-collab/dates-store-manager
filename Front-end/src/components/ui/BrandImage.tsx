import { useEffect, useMemo, useState, type ReactNode } from 'react';

/** الشعار الثابت: ملف بيتحط في Front-end/public/logo.png وبيفضل موجود مع كل نشر */
export const STATIC_LOGO = '/logo.png';

interface BrandImageProps {
  /** الشعار المرفوع من الإعدادات (ممكن يختفي على الاستضافة المجانية) */
  uploaded?: string | null;
  className?: string;
  /** بيظهر لو مفيش ولا شعار شغال */
  fallback?: ReactNode;
}

/**
 * ترتيب الشعار: 1) /logo.png الثابت  2) الشعار المرفوع  3) الأيقونة الافتراضية.
 * لو صورة منهم ما اتحملتش (مش موجودة / اتمسحت) بينتقل تلقائيًا للي بعدها بدل ما تظهر صورة مكسورة.
 */
export default function BrandImage({ uploaded, className, fallback = null }: BrandImageProps) {
  const sources = useMemo(() => [STATIC_LOGO, ...(uploaded ? [uploaded] : [])], [uploaded]);
  const [idx, setIdx] = useState(0);
  useEffect(() => setIdx(0), [sources]);

  if (idx >= sources.length) return <>{fallback}</>;
  return <img src={sources[idx]} alt="" className={className} onError={() => setIdx((i) => i + 1)} />;
}
