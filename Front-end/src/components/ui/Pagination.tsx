interface PaginationProps {
  page: number;
  pageCount: number;
  onChange: (p: number) => void;
  total: number;
  pageSize: number;
  compactOnMobile?: boolean;
}

export default function Pagination({ page, pageCount, onChange, total, pageSize, compactOnMobile }: PaginationProps) {
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-sage-100 px-4 py-3">
      <p className="text-xs text-sage-600">
        عرض <span className="font-semibold text-palm-800">{from}</span> – <span className="font-semibold text-palm-800">{to}</span> من <span className="font-semibold text-palm-800">{total}</span>
      </p>
      <div className="flex items-center gap-1">
        <button
          onClick={() => onChange(Math.max(1, page - 1))}
          disabled={page <= 1}
          className={`rounded-md px-2.5 py-1.5 text-xs font-medium text-palm-700 transition-colors hover:bg-sage-100 disabled:opacity-40 ${compactOnMobile ? 'border border-sage-200 px-4 py-2 sm:border-0 sm:px-2.5 sm:py-1.5' : ''}`}
        >
          السابق
        </button>
        {Array.from({ length: Math.min(pageCount, 7) }, (_, i) => {
          let p = i + 1;
          if (pageCount > 7) {
            const start = Math.max(1, Math.min(page - 2, pageCount - 6));
            p = start + i;
          }
          return (
            <button
              key={p}
              onClick={() => onChange(p)}
              className={`h-8 w-8 rounded-md text-xs font-semibold transition-colors ${
                compactOnMobile ? 'hidden sm:block ' : ''
              }${p === page ? 'bg-palm-700 text-cream-50' : 'text-palm-700 hover:bg-sage-100'}`}
            >
              {p}
            </button>
          );
        })}
        <button
          onClick={() => onChange(Math.min(pageCount, page + 1))}
          disabled={page >= pageCount}
          className={`rounded-md px-2.5 py-1.5 text-xs font-medium text-palm-700 transition-colors hover:bg-sage-100 disabled:opacity-40 ${compactOnMobile ? 'border border-sage-200 px-4 py-2 sm:border-0 sm:px-2.5 sm:py-1.5' : ''}`}
        >
          التالي
        </button>
      </div>
    </div>
  );
}
