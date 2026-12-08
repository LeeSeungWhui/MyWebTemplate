/**
 * 파일명: src/components/Tooltip.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 호버와 포커스 정보 안내 및 Escape 닫기
 */

import { useEffect, useId } from 'react';
import { useEasyObjRef } from '../lib/easy/useEasyObjRef';
import { Button } from './Button';

type TooltipProps = { label: string; text: string };

/** @description 설명만 보여 주고 포커스는 호출 버튼에 유지 */
function Tooltip({ label, text }: TooltipProps) {
  const id = useId();
  const [ui, uiRef] = useEasyObjRef(() => ({
    hasFocus: false,
    hasPointer: false,
    isDismissed: false,
  }));
  const uiObj = uiRef.current;
  const isOpen = !ui.isDismissed && (ui.hasFocus || ui.hasPointer);

  /** @description 툴팁이 보이는 동안 Escape를 닫기 동작으로 연결 */
  useEffect(() => {
    if (!isOpen) return;
    /** @description 포커스나 호버 중 Escape 안내 제거 */
    function handleEscape(event: KeyboardEvent): void {
      if (event.key === 'Escape' && !event.defaultPrevented) uiRef.current.isDismissed = true;
    }
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [isOpen, uiRef]);

  return (
    <span
      className="relative inline-block"
      onPointerEnter={() => {
        uiObj.hasPointer = true;
        uiObj.isDismissed = false;
      }}
      onPointerLeave={() => {
        uiObj.hasPointer = false;
      }}
    >
      <Button
        type="button"
        tone="secondary"
        aria-describedby={id}
        onFocus={() => {
          uiObj.hasFocus = true;
          uiObj.isDismissed = false;
        }}
        onBlur={() => {
          uiObj.hasFocus = false;
        }}
      >
        {label}
      </Button>
      <span
        id={id}
        role="tooltip"
        hidden={!isOpen}
        className="absolute top-full left-0 z-10 w-[200px] rounded-md border border-line bg-surface p-2 text-sm shadow-md"
      >
        {text}
      </span>
    </span>
  );
}

export { Tooltip };
