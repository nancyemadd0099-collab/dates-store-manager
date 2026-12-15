import { useEffect, type ReactNode } from 'react';
import type { UseQueryResult } from '@tanstack/react-query';
import { toApiError } from '@/api/errors';
import { Card } from '@/components/ui/Card';
import DataTable, { type Column } from '@/components/ui/DataTable';
import EmptyState from '@/components/ui/EmptyState';
import ErrorState from '@/components/ui/ErrorState';
import Pagination from '@/components/ui/Pagination';
import Skeleton from '@/components/ui/Skeleton';
import type { Paginated } from '@/types';

interface ServerTableProps<T> {
  query: UseQueryResult<Paginated<T>>;
  columns: Column<T>[];
  page: number;
  onPageChange: (page: number) => void;
  pageSize: number;
  onRowClick?: (row: T) => void;
  emptyIcon?: ReactNode;
  emptyTitle: string;
  emptyDescription?: string;
  emptyAction?: ReactNode;
  compactPaginationOnMobile?: boolean;
}

export default function ServerTable<T>({
  query,
  columns,
  page,
  onPageChange,
  pageSize,
  onRowClick,
  emptyIcon,
  emptyTitle,
  emptyDescription,
  emptyAction,
  compactPaginationOnMobile,
}: ServerTableProps<T>) {
  const { data, isPending, isError, error, refetch, isPlaceholderData } = query;

  // لو الصفحة الحالية ما بقتش موجودة (مثلًا بعد تغيير فلتر): نرجع للصفحة الأولى
  useEffect(() => {
    if (isError && page > 1 && toApiError(error).status === 404) onPageChange(1);
  }, [isError, error, page, onPageChange]);

  return (
    <Card>
      {isPending ? (
        <div className="space-y-3 p-4">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-12" />
          ))}
        </div>
      ) : isError && !data ? (
        <ErrorState error={error} onRetry={() => refetch()} />
      ) : data && data.count === 0 ? (
        <EmptyState icon={emptyIcon} title={emptyTitle} description={emptyDescription} action={emptyAction} />
      ) : data ? (
        <div className={`transition-opacity ${isPlaceholderData ? 'opacity-60' : ''}`}>
          <DataTable columns={columns} rows={data.results} onRowClick={onRowClick} />
          <Pagination
            page={page}
            pageCount={Math.max(1, Math.ceil(data.count / pageSize))}
            onChange={onPageChange}
            total={data.count}
            pageSize={pageSize}
            compactOnMobile={compactPaginationOnMobile}
          />
        </div>
      ) : null}
    </Card>
  );
}