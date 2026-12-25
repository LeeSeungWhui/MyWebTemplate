/**
 * 파일명: src/components/OverlayIcon.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 오버레이의 상태별 기호와 색상
 */

import type { JSX } from 'react';
import { Icon } from './Icon.tsx';

/** 오버레이 강조 계약 */
interface OverlayTone {
  /** 상태별 강조 색상 */
  tone: 'info' | 'success' | 'warning' | 'error';
}

const toneIconMap: { info: 'info'; success: 'check'; warning: 'warning'; error: 'error' } = {
  info: 'info',
  success: 'check',
  warning: 'warning',
  error: 'error',
};

const toneClassMap: { info: string; success: string; warning: string; error: string } = {
  info: 'border-accent-border bg-accent-soft text-accent',
  success: 'border-success-border bg-success-soft text-success',
  warning: 'border-warning-border bg-warning-soft text-warning',
  error: 'border-danger-border bg-danger-soft text-danger',
};

/** 상태 기호 표시 계약 */
interface OverlayIconProps {
  /** 오버레이 강조 */
  tone: OverlayTone['tone'];
}

/**
 * @description 오버레이 본문과 함께 표시하는 장식용 상태 기호
 * @param props - 오버레이 강조
 * @returns 톤별 원형 상태 기호
 * @throws 없음
 */
const OverlayIcon = ({ tone }: OverlayIconProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <span
      className={`inline-flex size-10 shrink-0 items-center justify-center rounded-full border text-lg leading-none font-bold ${toneClassMap[tone]}`}
      data-tone={tone}
    >
      <Icon name={toneIconMap[tone]} />
    </span>
  );
};

export type { OverlayIconProps, OverlayTone };
export { OverlayIcon };
