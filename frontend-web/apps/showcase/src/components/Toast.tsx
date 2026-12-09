/**
 * 파일명: src/components/Toast.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 포커스를 빼앗지 않는 알림
 */

import { useEffect, useEffectEvent, useRef } from 'react';
import { Icon } from './Icon';
import { OverlayIcon, type OverlayTone } from './OverlayIcon';

const positions = {
  'top-left': 'top-4 left-4',
  'top-center': 'top-4 left-1/2 -translate-x-1/2',
  'top-right': 'top-4 right-4',
  'bottom-left': 'bottom-4 left-4',
  'bottom-center': 'bottom-4 left-1/2 -translate-x-1/2',
  'bottom-right': 'right-4 bottom-4',
};

type ToastProps = {
  message: string | undefined;
  tone?: OverlayTone;
  position?: keyof typeof positions;
  onClose: () => void;
};

/** @description 열린 알림만 Escape로 닫고 알림 내 포커스를 원래 컨트롤로 복구 */
function Toast({ message, tone = 'info', position = 'bottom-right', onClose }: ToastProps) {
  const toastRef = useRef<HTMLDivElement>(null);
  const dismiss = useEffectEvent(onClose);
  /** @description 표시 중에만 Escape 이벤트 구독 */
  useEffect(() => {
    const toast = toastRef.current;
    if (!message || !toast) return;
    const opener = document.activeElement;
    /** @description 알림 종료 후 원래 활성 컨트롤 복구 */
    function handleEscape(event: KeyboardEvent): void {
      if (
        event.key !== 'Escape' ||
        event.defaultPrevented ||
        document.querySelector('dialog[open]')
      )
        return;
      dismiss();
    }
    /** @description 분리 전 알림 내 키보드 포커스 보존 */
    function restore(event: FocusEvent): void {
      if (event.relatedTarget === null && opener instanceof HTMLElement && opener.isConnected)
        opener.focus();
    }
    document.addEventListener('keydown', handleEscape);
    toast.addEventListener('focusout', restore);
    return () => {
      document.removeEventListener('keydown', handleEscape);
      toast.removeEventListener('focusout', restore);
      if (
        (toast.contains(document.activeElement) || document.activeElement === document.body) &&
        opener instanceof HTMLElement &&
        opener.isConnected
      )
        opener.focus({ preventScroll: true });
    };
  }, [message]);

  if (!message) return null;
  return (
    <div
      ref={toastRef}
      data-toast-surface="true"
      data-position={position}
      className={`fixed z-30 flex w-max max-w-[calc(100%-32px)] items-center gap-3 rounded-[12px] border border-line bg-surface p-3 text-content shadow-lg ${positions[position]}`}
    >
      <OverlayIcon tone={tone} />
      <p role="status" className="min-w-0 text-sm whitespace-pre-line wrap-break-word break-keep">
        {message}
      </p>
      <button
        type="button"
        onClick={onClose}
        aria-label="닫기"
        className="inline-flex size-8 shrink-0 items-center justify-center rounded-full text-heading leading-none text-muted transition-colors hover:bg-page hover:text-content"
      >
        <Icon name="close" />
      </button>
    </div>
  );
}

export { Toast };
