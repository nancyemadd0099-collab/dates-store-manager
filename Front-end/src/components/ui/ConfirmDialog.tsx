import { type ReactNode, useEffect } from 'react';
import { AlertTriangle } from 'lucide-react';
import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary' | 'gold';
  onConfirm: () => void;
  onClose: () => void;
}

export default function ConfirmDialog({
  open, title, description, confirmLabel = 'تأكيد', cancelLabel = 'إلغاء',
  tone = 'primary', onConfirm, onClose,
}: ConfirmDialogProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>{cancelLabel}</Button>
          <Button
            variant={tone === 'danger' ? 'danger' : tone === 'gold' ? 'gold' : 'primary'}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="flex gap-3">
        <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gold-100 text-gold-700">
          <AlertTriangle className="h-5 w-5" />
        </div>
        <div className="text-sm text-palm-800">{description}</div>
      </div>
    </Modal>
  );
}
