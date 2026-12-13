/**
 * 파일명: src/components/Badge.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 보조 상태 라벨
 */

import type { JSX, ReactNode } from 'react';

const toneClassMap: { neutral: string; info: string; success: string; warning: string; error: string } = {
  neutral: 'border-line bg-surface-subtle text-muted',
  info: 'border-accent-border bg-accent-soft text-accent',
  success: 'border-success-border bg-success-soft text-success',
  warning: 'border-warning-border bg-warning-soft text-warning',
  error: 'border-danger-border bg-danger-soft text-danger',
};

/** 상태 라벨 계약 */
interface BadgeProps {
  /** 라벨 내용 */
  children: ReactNode;
  /** 상태 톤 */
  tone?: keyof typeof toneClassMap;
}

/**
 * @description 색과 문구를 함께 쓰는 작은 상태 라벨
 * @param props - 라벨 내용과 톤
 * @returns 점 표시가 포함된 상태 라벨
 * @throws 없음
 */
const Badge = ({ tone = 'neutral', children }: BadgeProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${toneClassMap[tone]}`}
      data-tone={tone}
    >
      <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-current" />
      {children}
    </span>
  );
};

export type { BadgeProps };
export { Badge };
