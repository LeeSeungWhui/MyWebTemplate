/**
 * 파일명: src/components/Tooltip.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 호버와 포커스 정보 안내 및 Escape 닫기
 */

import { Button } from '@myweb/ui/Button';
import { useId, useLayoutEffect } from 'react';
import { useEasyObjRef } from '../lib/easy/useEasyObjRef';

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

  /** @description 툴팁이 표시되는 커밋부터 Escape로 바로 닫을 수 있도록 리스너 동기화 */
  useLayoutEffect(() => {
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
        if (!uiObj.hasFocus) uiObj.isDismissed = false;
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
        className="absolute top-full left-0 z-20 mt-2 w-[220px] rounded-md bg-tooltip-bg px-3 py-2 text-xs leading-relaxed text-tooltip-text shadow-lg before:absolute before:inset-x-0 before:-top-2 before:h-2"
      >
        <span
          aria-hidden="true"
          className="absolute -top-1 left-4 size-2 rotate-45 bg-tooltip-bg"
        />
        {text}
      </span>
    </span>
  );
}

export { Tooltip };
