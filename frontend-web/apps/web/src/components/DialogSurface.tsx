/**
 * 파일명: src/components/DialogSurface.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 네이티브 모달 포커스와 수명 주기
 */

import { type ReactNode, useEffect, useId, useRef } from 'react';
import { Button } from './Button';

type DialogProps = {
  open: boolean;
  title: string;
  children: ReactNode;
  onClose: () => void;
};

type DialogSurfaceProps = DialogProps & {
  variant: 'modal' | 'drawer';
  role?: 'dialog' | 'alertdialog';
};

/** @description 네이티브 상위 레이어·탭 제한, Escape 및 닫기 시 원래 포커스 복구 */
function DialogSurface({ open, title, children, onClose, variant, role }: DialogSurfaceProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  /** @description 열린 동안만 모달을 유지하고 언마운트에서도 닫기 */
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog) return;
    const opener = document.activeElement;
    dialog.showModal();
    dialog.querySelector('button')?.focus();
    return () => {
      dialog.close();
      if (opener instanceof HTMLElement && opener.isConnected)
        opener.focus({ preventScroll: true });
    };
  }, [open]);

  if (!open) return null;
  return (
    <dialog
      ref={dialogRef}
      role={role}
      aria-labelledby={titleId}
      aria-modal="true"
      data-variant={variant}
      className="fixed m-auto max-h-[min(760px,90dvh)] w-[calc(100%-32px)] max-w-[480px] rounded-md border border-line bg-surface p-5 text-content shadow-lg backdrop:bg-overlay data-[variant=drawer]:inset-y-0 data-[variant=drawer]:right-0 data-[variant=drawer]:left-auto data-[variant=drawer]:m-0 data-[variant=drawer]:h-dvh data-[variant=drawer]:max-h-none data-[variant=drawer]:rounded-none"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="mb-4 flex items-start justify-between gap-4">
        <h2
          id={titleId}
          className="self-center text-heading font-semibold wrap-break-word break-keep"
        >
          {title}
        </h2>
        <Button type="button" tone="secondary" onClick={onClose}>
          닫기
        </Button>
      </div>
      {children}
    </dialog>
  );
}

export type { DialogProps };
export { DialogSurface };
