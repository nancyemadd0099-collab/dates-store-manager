import { AlertTriangle, RefreshCw } from 'lucide-react';
import { toApiError } from '@/api/errors';
import Button from '@/components/ui/Button';

export default function ErrorState({ error, onRetry }: { error?: unknown; onRetry?: () => void }) {
  const message = toApiError(error).message ?? 'حدث خطأ غير متوقع';
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-red-500">
        <AlertTriangle className="h-7 w-7" />
      </div>
      <div>
        <p className="font-semibold text-palm-900">تعذّر تحميل البيانات</p>
        <p className="mt-1 max-w-sm text-sm text-sage-600">{message}</p>
      </div>
      {onRetry && (
        <Button variant="secondary" icon={<RefreshCw className="h-4 w-4" />} onClick={onRetry}>
          إعادة المحاولة
        </Button>
      )}
    </div>
  );
}