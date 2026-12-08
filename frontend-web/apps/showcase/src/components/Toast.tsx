/**
 * 파일명: src/components/Toast.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 포커스를 빼앗지 않는 알림
 */

import { useEffect, useEffectEvent, useRef } from 'react';
import { Button } from './Button';

type ToastProps = { message: string | undefined; onClose: () => void };

/** @description 열린 알림만 Escape로 닫고 알림 내 포커스를 원래 컨트롤로 복구 */
function Toast({ message, onClose }: ToastProps) {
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
      className="fixed right-4 bottom-4 z-10 flex max-w-[calc(100%-32px)] items-center gap-3 rounded-md border border-line bg-surface p-3 shadow-lg"
    >
      <p role="status" className="text-sm wrap-break-word break-keep">
        {message}
      </p>
      <Button type="button" tone="secondary" onClick={onClose}>
        닫기
      </Button>
    </div>
  );
}

export { Toast };
