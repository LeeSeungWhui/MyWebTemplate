/**
 * 파일명: src/components/Confirm.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 명시적 확인과 취소 대화상자
 */

import { useId } from 'react';
import { Button } from './Button';
import { DialogSurface } from './DialogSurface';
import { OverlayIcon } from './OverlayIcon';

type ConfirmProps = {
  open: boolean;
  title: string;
  message: string;
  tone?: 'info' | 'warning' | 'danger';
  cancelLabel?: string;
  confirmLabel?: string;
  onClose: () => void;
  onConfirm: () => void;
};

/** @description 취소에 초기 포커스를 두는 확인 대화상자 */
function Confirm({
  open,
  title,
  message,
  tone = 'info',
  cancelLabel = '취소',
  confirmLabel = '확인',
  onClose,
  onConfirm,
}: ConfirmProps) {
  const descriptionId = useId();

  /** @description 대화상자 닫기 후 확인 콜백 실행 */
  function confirmAction(): void {
    onClose();
    onConfirm();
  }

  return (
    <DialogSurface
      open={open}
      title={title}
      onClose={onClose}
      variant="modal"
      role="alertdialog"
      describedBy={descriptionId}
      showCloseButton={false}
      closeOnBackdrop={false}
    >
      <div className="flex items-start gap-3">
        <OverlayIcon tone={tone === 'danger' ? 'error' : tone} />
        <p
          id={descriptionId}
          className="min-w-0 self-center text-sm whitespace-pre-line text-muted wrap-break-word break-keep"
        >
          {message}
        </p>
      </div>
      <div className="mt-6 flex justify-end gap-2 border-t border-line pt-4">
        <Button type="button" tone="secondary" data-dialog-initial-focus="true" onClick={onClose}>
          {cancelLabel}
        </Button>
        <Button
          type="button"
          tone={tone === 'danger' ? 'danger' : 'primary'}
          onClick={confirmAction}
        >
          {confirmLabel}
        </Button>
      </div>
    </DialogSurface>
  );
}

export { Confirm };
