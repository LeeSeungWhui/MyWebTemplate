/**
 * 파일명: src/components/Confirm.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 명시적 확인과 취소 대화상자
 */

import { Button } from './Button';
import { DialogSurface } from './DialogSurface';

type ConfirmProps = {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  onClose: () => void;
  onConfirm: () => void;
};

/** @description 안전 동작에 초기 포커스를 두고 명시적으로 확인한 경우에만 실행 */
function Confirm({
  open,
  title,
  message,
  confirmLabel = '확인',
  onClose,
  onConfirm,
}: ConfirmProps) {
  return (
    <DialogSurface open={open} title={title} onClose={onClose} variant="modal" role="alertdialog">
      <p className="mb-4 text-muted wrap-break-word break-keep">{message}</p>
      <Button
        type="button"
        onClick={() => {
          onClose();
          onConfirm();
        }}
      >
        {confirmLabel}
      </Button>
    </DialogSurface>
  );
}

export { Confirm };
