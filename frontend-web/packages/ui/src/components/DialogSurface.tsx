/**
 * 파일명: src/components/DialogSurface.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 네이티브 모달·드로어의 수명 주기와 포커스
 */

import {
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  type RefObject,
  type SyntheticEvent,
  useEffect,
  useId,
  useRef,
} from 'react';
import { Icon } from './Icon';

type DialogSize = 'sm' | 'md' | 'lg' | 'xl';
type DrawerSide = 'right' | 'left' | 'top' | 'bottom';
type DialogProps = {
  open: boolean;
  title: string;
  children: ReactNode;
  onClose: () => void;
  size?: DialogSize;
  closeOnBackdrop?: boolean;
};

type DialogSurfaceProps = DialogProps & {
  variant: 'modal' | 'drawer';
  side?: DrawerSide;
  role?: 'dialog' | 'alertdialog';
  describedBy?: string;
  showCloseButton?: boolean;
  collapseButton?: boolean;
};

const sizes = {
  sm: {
    modal: 'max-w-[360px]',
    drawerWidth: 'max-w-[320px]',
    drawerHeight: 'max-h-[min(320px,80dvh)]',
  },
  md: { modal: 'max-w-[480px]', drawerWidth: 'max-w-[420px]', drawerHeight: 'max-h-[80dvh]' },
  lg: { modal: 'max-w-[640px]', drawerWidth: 'max-w-[560px]', drawerHeight: 'max-h-[85dvh]' },
  xl: { modal: 'max-w-[800px]', drawerWidth: 'max-w-[720px]', drawerHeight: 'max-h-[90dvh]' },
};

const drawerSides = {
  right: {
    panel: 'inset-y-0 right-0 left-auto h-dvh max-h-none rounded-l-[12px]',
    edge: 'top-1/2 left-1 -translate-y-1/2',
    padding: 'pl-9',
    icon: 'next',
  },
  left: {
    panel: 'inset-y-0 right-auto left-0 h-dvh max-h-none rounded-r-[12px]',
    edge: 'top-1/2 right-1 -translate-y-1/2',
    padding: 'pr-9',
    icon: 'previous',
  },
  top: {
    panel: 'inset-x-0 top-0 bottom-auto max-w-none rounded-b-[12px]',
    edge: 'bottom-1 left-1/2 -translate-x-1/2',
    padding: 'pb-9',
    icon: 'up',
  },
  bottom: {
    panel: 'inset-x-0 top-auto bottom-0 max-w-none rounded-t-[12px]',
    edge: 'top-1 left-1/2 -translate-x-1/2 rotate-180',
    padding: 'pt-9',
    icon: 'up',
  },
} as const;

/** @description 네이티브 닫기 및 연결된 오프너로 포커스 복구 */
function closeDialog(
  dialog: HTMLDialogElement,
  openerRef: RefObject<Element | null>,
  closingFromEffectRef: RefObject<boolean>,
): void {
  if (dialog.open) {
    closingFromEffectRef.current = true;
    dialog.close();
  }
  const opener = openerRef.current;
  openerRef.current = null;
  if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
}

/** @description 애니메이션을 위해 셸을 유지하는 네이티브 모달·드로어 */
function DialogSurface({
  open,
  title,
  children,
  onClose,
  size = 'md',
  closeOnBackdrop = true,
  variant,
  side = 'right',
  role,
  describedBy,
  showCloseButton = true,
  collapseButton = false,
}: DialogSurfaceProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const openerRef = useRef<Element | null>(null);
  const backdropPressRef = useRef(false);
  const closingFromEffectRef = useRef(false);
  const isDrawer = variant === 'drawer';
  const showCollapse = isDrawer && collapseButton;
  const sideLayout = drawerSides[side];
  const drawerSize =
    side === 'left' || side === 'right' ? sizes[size].drawerWidth : sizes[size].drawerHeight;
  const panelLayout = isDrawer
    ? `m-0 w-full ${sideLayout.panel} ${drawerSize}`
    : `m-auto max-h-[min(760px,90dvh)] w-[calc(100%-32px)] rounded-[12px] ${sizes[size].modal}`;

  /** @description 열린 상태 동기화 및 지정된 초기 포커스 이동 */
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      backdropPressRef.current = false;
      closingFromEffectRef.current = false;
      openerRef.current = document.activeElement;
      dialog.showModal();
      const initialFocus =
        dialog.querySelector<HTMLElement>('[data-dialog-initial-focus]:not(:disabled)') ??
        dialog.querySelector('button:not([disabled])');
      initialFocus?.focus();
    } else if (!open) {
      closeDialog(dialog, openerRef, closingFromEffectRef);
    }
  }, [open]);

  /** @description 열린 패널 언마운트 시 포커스 복구 */
  useEffect(() => {
    const dialog = dialogRef.current;
    return () => {
      if (dialog) closeDialog(dialog, openerRef, closingFromEffectRef);
    };
  }, []);

  /** @description 네이티브 Escape 요청을 부모의 닫기 상태 전환으로 전달 */
  function handleCancel(event: SyntheticEvent<HTMLDialogElement>): void {
    event.preventDefault();
    onClose();
  }

  /** @description 상태 전환이나 재열기 전에 발생한 close 이벤트를 제외한 네이티브 닫기 동기화 */
  function handleNativeClose(event: SyntheticEvent<HTMLDialogElement>): void {
    if (open && !closingFromEffectRef.current && !event.currentTarget.open) onClose();
  }

  /** @description 포인터가 백드롭에서 눌렸는지 기록 */
  function handleBackdropPointerDown(event: PointerEvent<HTMLDialogElement>): void {
    backdropPressRef.current = closeOnBackdrop && event.target === event.currentTarget;
  }

  /** @description 포인터 입력의 시작과 끝이 모두 백드롭일 때만 닫기 */
  function handleBackdropClick(event: MouseEvent<HTMLDialogElement>): void {
    const startedOnBackdrop = backdropPressRef.current;
    backdropPressRef.current = false;
    if (closeOnBackdrop && startedOnBackdrop && event.target === event.currentTarget) onClose();
  }

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: Native Escape emits cancel; the backdrop is not a focus target.
    <dialog
      ref={dialogRef}
      role={role}
      aria-labelledby={titleId}
      aria-describedby={describedBy}
      aria-modal="true"
      data-variant={variant}
      data-side={isDrawer ? side : undefined}
      className={`fixed overflow-hidden border border-line bg-surface p-0 text-content shadow-xl backdrop:bg-overlay ${panelLayout}`}
      onCancel={handleCancel}
      onClose={handleNativeClose}
      onPointerDown={handleBackdropPointerDown}
      onClick={handleBackdropClick}
    >
      <div
        className={`flex h-full max-h-[inherit] flex-col ${showCollapse ? sideLayout.padding : ''}`}
      >
        <div
          className={`flex shrink-0 items-start justify-between gap-3 px-5 ${showCloseButton ? 'border-b border-line py-3.5' : 'pt-5 pb-3'}`}
        >
          <h2
            id={titleId}
            className="min-w-0 text-heading font-semibold wrap-break-word break-keep"
          >
            {title}
          </h2>
          {showCloseButton && (
            <button
              type="button"
              onClick={onClose}
              aria-label="닫기"
              className="-mr-2 inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-transparent text-heading leading-none text-muted transition-colors hover:border-line hover:bg-page hover:text-content"
            >
              <Icon name="close" />
            </button>
          )}
        </div>
        <div className={`min-h-0 flex-1 overflow-y-auto px-5 ${showCloseButton ? 'py-4' : 'pb-5'}`}>
          {children}
        </div>
        {showCollapse && (
          <button
            type="button"
            onClick={onClose}
            aria-label="드로어 접기"
            className={`absolute inline-flex size-6 items-center justify-center rounded-full border border-line bg-surface text-muted transition-colors hover:bg-page hover:text-content ${sideLayout.edge}`}
          >
            <Icon name={sideLayout.icon} />
          </button>
        )}
      </div>
    </dialog>
  );
}

export type { DialogProps, DrawerSide };
export { DialogSurface };
