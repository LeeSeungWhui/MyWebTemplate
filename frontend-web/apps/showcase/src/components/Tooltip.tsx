/**
 * 파일명: src/components/Tooltip.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 호버와 포커스 정보 안내 및 Escape 닫기
 */

import { Button } from '@myweb/ui/Button';
import { type JSX, useId, useLayoutEffect } from 'react';
import { useImmer } from 'use-immer';

/** 툴팁 계약 */
interface TooltipProps {
  /** 트리거 이름 */
  label: string;
  /** 보조 설명 */
  text: string;
}

/** 툴팁 표시 상태 계약 */
interface TooltipState {
  /** 키보드 포커스 여부 */
  hasFocus: boolean;
  /** 포인터 진입 여부 */
  hasPointer: boolean;
  /** Escape 닫힘 여부 */
  isDismissed: boolean;
}

/**
 * @description 설명만 보여 주고 포커스는 호출 버튼에 유지
 * @param props - 트리거 이름과 보조 설명
 * @returns 포커스·호버·Escape 동작을 가진 안내
 * @throws 없음
 */
const Tooltip = ({ label, text }: TooltipProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */
  const tooltipId = useId();

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */
  const [tooltipState, updateTooltipState] = useImmer<TooltipState>({
    hasFocus: false,
    hasPointer: false,
    isDismissed: false,
  });
  const isOpen = !tooltipState.isDismissed && (tooltipState.hasFocus || tooltipState.hasPointer);

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */
  /** @description 툴팁이 표시되는 동안 Escape 닫기 리스너 동기화와 정리 */
  useLayoutEffect(() => {
    if (!isOpen) return;

    /**
     * @description 포커스나 호버 중 Escape 안내 제거
     * @param event - 문서 키 입력 이벤트
     * @returns 없음
     * @throws 없음
     */
    const handleEscape = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && !event.defaultPrevented) {
        updateTooltipState((draft) => {
          draft.isDismissed = true;
        });
      }
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [isOpen, updateTooltipState]);

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <span
      onPointerEnter={() => {
        updateTooltipState((draft) => {
          draft.hasPointer = true;
          if (!draft.hasFocus) draft.isDismissed = false;
        });
      }}
      onPointerLeave={() => {
        updateTooltipState((draft) => {
          draft.hasPointer = false;
        });
      }}
      className="relative inline-block"
    >
      <Button
        type="button"
        aria-describedby={tooltipId}
        tone="secondary"
        onFocus={() => {
          updateTooltipState((draft) => {
            draft.hasFocus = true;
            draft.isDismissed = false;
          });
        }}
        onBlur={() => {
          updateTooltipState((draft) => {
            draft.hasFocus = false;
          });
        }}
      >
        {label}
      </Button>
      <span
        id={tooltipId}
        role="tooltip"
        hidden={!isOpen}
        className="absolute top-full left-0 z-20 mt-2 w-[13.75rem] rounded-md bg-tooltip-bg px-3 py-2 text-xs leading-relaxed text-tooltip-text shadow-lg before:absolute before:inset-x-0 before:-top-2 before:h-2"
      >
        <span aria-hidden="true" className="absolute -top-1 left-4 size-2 rotate-45 bg-tooltip-bg" />
        {text}
      </span>
    </span>
  );
};

export { Tooltip };
