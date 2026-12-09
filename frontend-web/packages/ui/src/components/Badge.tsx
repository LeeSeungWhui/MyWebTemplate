/**
 * 파일명: src/components/Badge.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 보조 상태 라벨
 */

import type { ReactNode } from 'react';

export type BadgeTone = 'neutral' | 'info' | 'success' | 'warning' | 'error';

type BadgeProps = { children: ReactNode; tone?: BadgeTone };

const toneStyles = {
  neutral: 'border-line bg-surface-subtle text-muted',
  info: 'border-accent-border bg-accent-soft text-accent',
  success: 'border-success-border bg-success-soft text-success',
  warning: 'border-warning-border bg-warning-soft text-warning',
  error: 'border-danger-border bg-danger-soft text-danger',
};

/** @description 색과 문구를 함께 쓰는 작은 상태 라벨 */
function Badge({ tone = 'neutral', children }: BadgeProps) {
  return (
    <span
      data-tone={tone}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${toneStyles[tone]}`}
    >
      <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-current" />
      {children}
    </span>
  );
}

export { Badge };
