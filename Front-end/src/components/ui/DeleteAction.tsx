import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { useInvalidateAll } from '@/api/hooks';
import { handleMutationError } from '@/api/resources';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import { toast } from '@/components/ui/Toast';

interface DeleteActionProps {
  title: string;
  description: string;
  successMessage: string;
  onDelete: () => Promise<unknown>;
}

/** زرار حذف (أيقونة) مع نافذة تأكيد. لو السيرفر رفض الحذف بيظهر السبب في رسالة */
export default function DeleteAction({ title, description, successMessage, onDelete }: DeleteActionProps) {
  const invalidate = useInvalidateAll();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  async function confirm() {
    if (busy) return;
    setBusy(true);
    try {
      await onDelete();
      await invalidate();
      toast('success', successMessage);
    } catch (err) {
      handleMutationError(err, 'تعذّر الحذف');
    } finally {
      setBusy(false);
      setOpen(false);
    }
  }

  // الـ span بيمنع الضغطة من الوصول لصف الجدول (وإلا هيفتح صفحة التفاصيل)
  return (
    <span onClick={(e) => e.stopPropagation()}>
      <button
        onClick={() => setOpen(true)}
        className="rounded-md p-1.5 text-sage-500 hover:bg-red-50 hover:text-red-600"
        title="حذف"
        aria-label="حذف"
      >
        <Trash2 className="h-4 w-4" />
      </button>
      <ConfirmDialog
        open={open}
        title={title}
        description={description}
        confirmLabel="حذف نهائي"
        tone="danger"
        onConfirm={confirm}
        onClose={() => !busy && setOpen(false)}
      />
    </span>
  );
}
