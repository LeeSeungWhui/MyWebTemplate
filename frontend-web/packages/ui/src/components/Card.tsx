/**
 * 파일명: src/components/Card.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 제목이 있는 정보 표면
 */

import { type ReactNode, useId } from 'react';

type CardProps = { title: string; children: ReactNode };

/** @description 콘텐츠를 제목으로 식별할 수 있는 독립 섹션 */
function Card({ title, children }: CardProps) {
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      className="min-w-0 rounded-lg border border-line bg-surface p-5 shadow-xs"
    >
      <h2 id={titleId} className="mb-3 text-base font-semibold wrap-break-word break-keep">
        {title}
      </h2>
      {children}
    </section>
  );
}

export { Card };
