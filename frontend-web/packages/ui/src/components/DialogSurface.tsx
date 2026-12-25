/**
 * 파일명: src/components/DialogSurface.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 네이티브 모달·드로어의 수명 주기와 포커스
 */

import {
  type JSX,
  type PointerEvent,
  type ReactNode,
  type RefObject,
  type SyntheticEvent,
  useEffect,
  useEffectEvent,
  useId,
  useRef,
} from 'react';
import { Icon } from './Icon.tsx';

/** 드로어 방향 계약 */
interface DrawerSide {
  /** 드로어가 붙는 화면 가장자리 */
  side: 'right' | 'left' | 'top' | 'bottom';
}

/** 모달·드로어 공통 계약 */
interface DialogBaseProps {
  /** 열림 여부 */
  open: boolean;
  /** 제목 문구 */
  title: string;
  /** 본문 내용 */
  children: ReactNode;
  /** 닫기 요청 처리 */
  onClose: () => void;
  /** 크기 단계 */
  size?: 'sm' | 'md' | 'lg' | 'xl';
  /** 백드롭 클릭 닫기 허용 여부 */
  closeOnBackdrop?: boolean;
}

/** 표면 표시 계약 */
interface DialogSurfaceProps extends DialogBaseProps {
  /** 표시 형태 */
  variant: 'modal' | 'drawer';
  /** 드로어가 붙는 가장자리 */
  side?: DrawerSide['side'];
  /** 대화상자 역할 */
  role?: 'dialog' | 'alertdialog';
  /** 설명 요소 식별자 */
  describedBy?: string;
  /** 닫기 버튼 표시 여부 */
  showCloseButton?: boolean;
  /** 접기 버튼 표시 여부 */
  collapseButton?: boolean;
}

const sizeClassMap: {
  sm: { modal: string; drawerWidth: string; drawerHeight: string };
  md: { modal: string; drawerWidth: string; drawerHeight: string };
  lg: { modal: string; drawerWidth: string; drawerHeight: string };
  xl: { modal: string; drawerWidth: string; drawerHeight: string };
} = {
  sm: {
    modal: 'max-w-[22.5rem]',
    drawerWidth: 'max-w-[20rem]',
    drawerHeight: 'max-h-[min(20rem,80dvh)]',
  },
  md: { modal: 'max-w-[30rem]', drawerWidth: 'max-w-[26.25rem]', drawerHeight: 'max-h-[80dvh]' },
  lg: { modal: 'max-w-[40rem]', drawerWidth: 'max-w-[35rem]', drawerHeight: 'max-h-[85dvh]' },
  xl: { modal: 'max-w-[50rem]', drawerWidth: 'max-w-[45rem]', drawerHeight: 'max-h-[90dvh]' },
};

const drawerSideClassMap: {
  right: { panel: string; edge: string; padding: string; icon: 'next' | 'previous' | 'up' };
  left: { panel: string; edge: string; padding: string; icon: 'next' | 'previous' | 'up' };
  top: { panel: string; edge: string; padding: string; icon: 'next' | 'previous' | 'up' };
  bottom: { panel: string; edge: string; padding: string; icon: 'next' | 'previous' | 'up' };
} = {
  right: {
    panel: 'inset-y-0 right-0 left-auto h-dvh max-h-none rounded-l-[0.75rem]',
    edge: 'top-1/2 left-1 -translate-y-1/2',
    padding: 'pl-9',
    icon: 'next',
  },
  left: {
    panel: 'inset-y-0 right-auto left-0 h-dvh max-h-none rounded-r-[0.75rem]',
    edge: 'top-1/2 right-1 -translate-y-1/2',
    padding: 'pr-9',
    icon: 'previous',
  },
  top: {
    panel: 'inset-x-0 top-0 bottom-auto max-w-none rounded-b-[0.75rem]',
    edge: 'bottom-1 left-1/2 -translate-x-1/2',
    padding: 'pb-9',
    icon: 'up',
  },
  bottom: {
    panel: 'inset-x-0 top-auto bottom-0 max-w-none rounded-t-[0.75rem]',
    edge: 'top-1 left-1/2 -translate-x-1/2 rotate-180',
    padding: 'pt-9',
    icon: 'up',
  },
};

/**
 * @description 네이티브 닫기 및 연결된 오프너로 포커스 복구
 * @param dialog - 닫을 네이티브 대화상자
 * @param openerRef - 열기 전 활성 요소 저장소
 * @returns 없음
 * @throws 없음
 */
const closeDialog = (dialog: HTMLDialogElement, openerRef: RefObject<Element | null>): void => {
  if (dialog.open) dialog.close();
  const opener = openerRef.current;
  openerRef.current = null;
  if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
};

/**
 * @description 애니메이션을 위해 셸을 유지하는 네이티브 모달·드로어
 * @param props - 표시 형태·열림 상태·제목·닫기 처리
 * @returns 포커스와 수명 주기를 관리하는 대화상자 표면
 * @throws 없음
 */
const DialogSurface = ({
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
}: DialogSurfaceProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const openerRef = useRef<Element | null>(null);
  const backdropPressTargetRef = useRef<EventTarget | null>(null);
  const isDrawer = variant === 'drawer';
  const showCollapse = isDrawer && collapseButton;
  const sideLayout = drawerSideClassMap[side];
  const drawerSize =
    side === 'left' || side === 'right' ? sizeClassMap[size].drawerWidth : sizeClassMap[size].drawerHeight;
  const panelLayout = isDrawer
    ? `m-0 w-full ${sideLayout.panel} ${drawerSize}`
    : `m-auto max-h-[min(47.5rem,90dvh)] w-[calc(100%-2rem)] rounded-[0.75rem] ${sizeClassMap[size].modal}`;

  /* 4. 커스텀 훅 ================================================================================================================== */
  const requestClose = useEffectEvent(onClose);

  /* 5. 함수 ======================================================================================================================= */
  /**
   * @description 포인터가 백드롭에서 눌렸는지 기록
   * @param event - 포인터 누름 이벤트
   * @returns 없음
   * @throws 없음
   */
  const handleBackdropPointerDown = (event: PointerEvent<HTMLDialogElement>): void => {
    backdropPressTargetRef.current = event.target;
  };

  /**
   * @description 네이티브 Escape 요청을 부모의 닫기 상태 전환으로 전달
   * @param event - 취소 이벤트
   * @returns 없음
   * @throws 없음
   */
  const handleCancel = (event: SyntheticEvent<HTMLDialogElement>): void => {
    event.preventDefault();
    onClose();
  };

  /**
   * @description 상태 전환이나 재열기 전에 발생한 close 이벤트를 제외한 네이티브 닫기 동기화
   * @param event - 닫기 이벤트
   * @returns 없음
   * @throws 없음
   */
  const handleNativeClose = (event: SyntheticEvent<HTMLDialogElement>): void => {
    if (open && !event.currentTarget.open) onClose();
  };

  /* 6. useEffect ================================================================================================================== */
  /** @description 열린 상태 동기화 및 지정된 초기 포커스 이동 */
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      backdropPressTargetRef.current = null;
      openerRef.current = document.activeElement;
      dialog.showModal();
      const initialFocus =
        dialog.querySelector<HTMLElement>('[data-dialog-initial-focus]:not(:disabled)') ??
        dialog.querySelector('button:not([disabled])');
      initialFocus?.focus();
    } else if (!open) {
      closeDialog(dialog, openerRef);
    }
  }, [open]);

  /** @description 열린 패널 언마운트 시 포커스 복구 */
  useEffect(() => {
    const dialog = dialogRef.current;
    return () => {
      if (dialog) closeDialog(dialog, openerRef);
    };
  }, []);

  /** @description 백드롭에서 시작하고 끝난 포인터 클릭에 대한 닫기 구독 */
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !open) return;

    /**
     * @description 백드롭에서 시작하고 끝난 포인터 클릭만 닫기 요청으로 전달
     * @param event - 네이티브 클릭 이벤트
     * @returns 없음
     * @throws 없음
     */
    const handleBackdropClick = (event: MouseEvent): void => {
      const pressedTarget = backdropPressTargetRef.current;
      backdropPressTargetRef.current = null;
      if (closeOnBackdrop && pressedTarget === dialog && event.target === dialog) requestClose();
    };
    dialog.addEventListener('click', handleBackdropClick);
    return () => {
      dialog.removeEventListener('click', handleBackdropClick);
    };
  }, [open, closeOnBackdrop]);

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <dialog
      role={role}
      aria-labelledby={titleId}
      aria-describedby={describedBy}
      aria-modal="true"
      ref={dialogRef}
      onCancel={handleCancel}
      onClose={handleNativeClose}
      onPointerDown={handleBackdropPointerDown}
      className={`fixed overflow-hidden border border-line bg-surface p-0 text-content shadow-xl backdrop:bg-overlay ${panelLayout}`}
      data-variant={variant}
      data-side={isDrawer ? side : undefined}
    >
      <div className={`flex h-full max-h-[inherit] flex-col ${showCollapse ? sideLayout.padding : ''}`}>
        <div
          className={`flex shrink-0 items-start justify-between gap-3 px-5 ${showCloseButton ? 'border-b border-line py-3.5' : 'pt-5 pb-3'}`}
        >
          <h2 id={titleId} className="min-w-0 text-heading font-semibold wrap-break-word break-keep">
            {title}
          </h2>
          {showCloseButton && (
            <button
              type="button"
              aria-label="닫기"
              onClick={onClose}
              className="-mr-2 inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-transparent text-heading leading-none text-muted transition-colors hover:border-line hover:bg-page hover:text-content"
            >
              <Icon name="close" />
            </button>
          )}
        </div>
        <div className={`min-h-0 flex-1 overflow-y-auto px-5 ${showCloseButton ? 'py-4' : 'pb-5'}`}>{children}</div>
        {showCollapse && (
          <button
            type="button"
            aria-label="드로어 접기"
            onClick={onClose}
            className={`absolute inline-flex size-6 items-center justify-center rounded-full border border-line bg-surface text-muted transition-colors hover:bg-page hover:text-content ${sideLayout.edge}`}
          >
            <Icon name={sideLayout.icon} />
          </button>
        )}
      </div>
    </dialog>
  );
};

export type { DialogBaseProps, DialogSurfaceProps, DrawerSide };
export { DialogSurface };
