/**
 * 파일명: src/components/OverlayIcon.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 오버레이의 상태별 기호와 색상
 */

import { Icon } from './Icon';

const toneIcons = { info: 'info', success: 'check', warning: 'warning', error: 'error' } as const;

const toneStyles = {
  info: 'border-accent-border bg-accent-soft text-accent',
  success: 'border-success-border bg-success-soft text-success',
  warning: 'border-warning-border bg-warning-soft text-warning',
  error: 'border-danger-border bg-danger-soft text-danger',
};

type OverlayTone = keyof typeof toneIcons;

/** @description 오버레이 본문과 함께 표시하는 장식용 상태 기호 */
function OverlayIcon({ tone }: { tone: OverlayTone }) {
  return (
    <span
      data-tone={tone}
      className={`inline-flex size-10 shrink-0 items-center justify-center rounded-full border text-lg leading-none font-bold ${toneStyles[tone]}`}
    >
      <Icon name={toneIcons[tone]} />
    </span>
  );
}

export type { OverlayTone };
export { OverlayIcon };
