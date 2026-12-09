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
    <div className="grid justify-items-start gap-2 rounded-md border border-line bg-surface p-5 wrap-break-word break-keep">
      <p className="font-semibold">{title}</p>
      {description && <p className="text-sm text-muted">{description}</p>}
      {children}
    </div>
  );
}

export { Empty };
