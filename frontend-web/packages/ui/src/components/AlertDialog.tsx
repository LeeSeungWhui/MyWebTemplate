/**
 * 파일명: src/components/AlertDialog.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 명시적 확인을 받는 모달형 알림
 */

import { useId } from 'react';
import { Button } from './Button';
import { DialogSurface } from './DialogSurface';
import { OverlayIcon, type OverlayTone } from './OverlayIcon';

type AlertDialogProps = {
  open: boolean;
  title?: string;
  message: string;
  tone?: OverlayTone;
  confirmLabel?: string;
  onClose: () => void;
  onConfirm?: () => void;
};

/** @description 알림 본문과 단일 확인 동작을 제공하는 대화상자 */
function AlertDialog({
  open,
  title = '알림',
  message,
  tone = 'info',
  confirmLabel = '확인',
  onClose,
  onConfirm,
}: AlertDialogProps) {
  const descriptionId = useId();

  /** @description 알림 닫기 후 선택적 확인 콜백 실행 */
  function acknowledge(): void {
    onClose();
    onConfirm?.();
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
        <OverlayIcon tone={tone} />
        <p
          id={descriptionId}
          className="min-w-0 self-center text-sm whitespace-pre-line text-muted wrap-break-word break-keep"
        >
          {message}
        </p>
      </div>
      <div className="mt-6 flex justify-end border-t border-line pt-4">
        <Button type="button" data-dialog-initial-focus="true" onClick={acknowledge}>
          {confirmLabel}
        </Button>
      </div>
    </DialogSurface>
  );
}

export { AlertDialog };
