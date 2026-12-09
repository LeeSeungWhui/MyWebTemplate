/**
 * 파일명: src/components/Badge.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 보조 상태 라벨
 */

import type { ReactNode } from 'react';

type BadgeProps = { children: ReactNode; tone?: 'neutral' | 'success' | 'error' };

/** @description 색과 문구를 함께 쓰는 작은 상태 라벨 */
function Badge({ tone = 'neutral', children }: BadgeProps) {
  return (
    <span
      data-tone={tone}
      className="inline-flex rounded-full border border-line bg-page px-2.5 py-0.5 text-sm text-muted data-[tone=success]:text-success data-[tone=error]:text-danger"
    >
      {children}
    </span>
  );
}

export { Badge };
