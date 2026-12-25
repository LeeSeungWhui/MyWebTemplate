/**
 * 파일명: src/components/Toast.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 포커스를 빼앗지 않는 알림
 */

import { type JSX, type RefObject, useEffect, useEffectEvent, useRef } from 'react';
import { Icon } from './Icon.tsx';
import { OverlayIcon, type OverlayTone } from './OverlayIcon.tsx';

const positionClassMap: {
  inline: string;
  'top-left': string;
  'top-center': string;
  'top-right': string;
  'bottom-left': string;
  'bottom-center': string;
  'bottom-right': string;
} = {
  inline: 'w-full min-w-0',
  'top-left': 'top-4 left-4',
  'top-center': 'top-4 left-1/2 -translate-x-1/2',
  'top-right': 'top-4 right-4',
  'bottom-left': 'bottom-4 left-4',
  'bottom-center': 'bottom-4 left-1/2 -translate-x-1/2',
  'bottom-right': 'right-4 bottom-4',
};

/** 알림 표시 계약 */
interface ToastProps {
  /** 표시할 메시지 */
  message: string | undefined;
  /** 원래 포커스가 사라진 경우 복귀할 조작 요소 */
  returnFocusRef?: RefObject<HTMLElement | null>;
  /** 알림 톤 */
  tone?: OverlayTone['tone'];
  /** 화면 위치 */
  position?: keyof typeof positionClassMap;
  /** 닫기 요청 처리 */
  onClose: () => void;
}

/**
 * @description 열린 알림만 Escape로 닫고 알림 내 포커스를 원래 컨트롤로 복구
 * @param props - 메시지·톤·위치·닫기 처리
 * @returns 메시지가 있을 때만 표시되는 알림
 * @throws 없음
 */
const Toast = ({
  message,
  tone = 'info',
  position = 'bottom-right',
  returnFocusRef,
  onClose,
}: ToastProps): JSX.Element | null => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */
  const toastRef = useRef<HTMLDivElement>(null);

  /* 4. 커스텀 훅 ================================================================================================================== */
  const dismiss = useEffectEvent(onClose);

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */
  /** @description 표시 중에만 Escape 이벤트 구독 */
  useEffect(() => {
    const toast = toastRef.current;
    if (!message || !toast) return;
    const opener = document.activeElement;

    /**
     * @description 업무 삭제나 대화상자 종료로 실행 요소가 사라진 경우 대체 포커스 사용
     * @returns 없음
     * @throws 없음
     */
    const restoreFocus = (): void => {
      if (opener instanceof HTMLElement && opener.isConnected && opener !== document.body && !toast.contains(opener)) {
        opener.focus({ preventScroll: true });
      } else {
        returnFocusRef?.current?.focus({ preventScroll: true });
      }
    };

    /**
     * @description 열린 대화상자가 없을 때 Escape로 알림 닫기
     * @param event - 네이티브 키보드 이벤트
     * @returns 없음
     * @throws 없음
     */
    const handleEscape = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || event.defaultPrevented || document.querySelector('dialog[open]')) return;
      dismiss();
    };

    /**
     * @description 분리 전 알림 내 키보드 포커스 보존
     * @param event - 네이티브 포커스 이벤트
     * @returns 없음
     * @throws 없음
     */
    const handleFocusOut = (event: FocusEvent): void => {
      if (event.relatedTarget === null) restoreFocus();
    };
    document.addEventListener('keydown', handleEscape);
    toast.addEventListener('focusout', handleFocusOut);
    return () => {
      document.removeEventListener('keydown', handleEscape);
      toast.removeEventListener('focusout', handleFocusOut);
      if (toast.contains(document.activeElement) || document.activeElement === document.body) restoreFocus();
    };
  }, [message, returnFocusRef]);

  /* 7. 렌더링 ===================================================================================================================== */
  if (!message) return null;
  return (
    <div
      ref={toastRef}
      className={`flex items-center gap-3 rounded-lg border border-line bg-surface p-3.5 text-content ${position === 'inline' ? '' : 'fixed z-30 w-max max-w-[calc(100%-2rem)] shadow-xl'} ${positionClassMap[position]}`}
      data-toast-surface="true"
      data-position={position}
    >
      <OverlayIcon tone={tone} />
      <p
        role="status"
        className={`min-w-0 text-sm whitespace-pre-line break-keep ${position === 'inline' ? 'flex-1 wrap-anywhere' : 'wrap-break-word'}`}
      >
        {message}
      </p>
      <button
        type="button"
        aria-label="닫기"
        onClick={onClose}
        className="inline-flex size-8 shrink-0 items-center justify-center rounded-full text-heading leading-none text-muted transition-colors hover:bg-page hover:text-content"
      >
        <Icon name="close" />
      </button>
    </div>
  );
};

export type { ToastProps };
export { Toast };
