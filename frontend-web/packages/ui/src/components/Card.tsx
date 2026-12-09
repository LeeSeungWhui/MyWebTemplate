/**
 * 파일명: src/components/Card.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 제목이 있는 정보 표면
 */

import { type ReactNode, useId } from 'react';

type CardProps = { title: string; children: ReactNode; action?: ReactNode };

const surfaceClassName = 'rounded-lg border border-line bg-surface shadow-xs';

/** @description 콘텐츠를 제목으로 식별할 수 있는 독립 섹션 */
function Card({ title, children, action }: CardProps) {
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className={`min-w-0 p-5 ${surfaceClassName}`}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <h2 id={titleId} className="min-w-0 text-base font-semibold wrap-break-word break-keep">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export { Card, surfaceClassName };
