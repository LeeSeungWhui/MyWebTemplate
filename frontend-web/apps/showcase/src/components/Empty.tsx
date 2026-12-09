/**
 * 파일명: src/components/Empty.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 빈 목록의 원인과 다음 행동
 */

import type { ReactNode } from 'react';

type EmptyProps = { title: string; description?: string; children?: ReactNode };

/** @description 빈 상태 설명과 선택적인 복구 동작 표시 */
function Empty({ title, description, children }: EmptyProps) {
  return (
    <div className="grid justify-items-center gap-2 rounded-lg border border-dashed border-line bg-surface-subtle/50 px-6 py-8 text-center wrap-break-word break-keep">
      <span aria-hidden="true" className="mb-1 size-8 rounded-full border-2 border-line" />
      <p className="text-base font-semibold">{title}</p>
      {description && <p className="text-sm text-muted">{description}</p>}
      {children}
    </div>
  );
}

export { Empty };
