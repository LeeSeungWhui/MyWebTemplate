/**
 * 파일명: src/components/OverlayIcon.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 오버레이의 상태별 기호와 색상
 */

import { Icon } from './Icon';

const toneIcons = { info: 'info', success: 'check', warning: 'warning', error: 'error' } as const;

type OverlayTone = keyof typeof toneIcons;

/** @description 오버레이 본문과 함께 표시하는 장식용 상태 기호 */
function OverlayIcon({ tone }: { tone: OverlayTone }) {
  return (
    <span
      data-tone={tone}
      className="inline-flex size-8 shrink-0 items-center justify-center rounded-full border border-line bg-page text-heading leading-none text-accent data-[tone=success]:text-success data-[tone=warning]:text-warning data-[tone=error]:text-danger"
    >
      <Icon name={toneIcons[tone]} />
    </span>
  );
}

export type { OverlayTone };
export { OverlayIcon };
