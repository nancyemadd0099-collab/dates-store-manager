/** مكان فاضي متحرك لحد ما البيانات توصل */
export default function Skeleton({ className = '' }: { className?: string }) {
  return <div aria-hidden="true" className={`shimmer-bg animate-shimmer rounded-lg bg-sage-100/60 ${className}`} />;
}