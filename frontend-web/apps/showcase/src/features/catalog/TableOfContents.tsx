/**
 * 파일명: src/features/catalog/TableOfContents.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: v1 순서를 유지하는 앵커 기반 목차
 */

import type { MouseEvent } from 'react';
import { catalogEntries } from './catalogEntries';

type TableOfContentsProps = {
  onNavigate?: (event: MouseEvent<HTMLAnchorElement>, id: string) => void;
};

/** @description 문서 순서와 동일한 번호·섹션 앵커 표시 */
function TableOfContents({ onNavigate }: TableOfContentsProps) {
  return (
    <nav aria-label="컴포넌트 목차">
      <ol className="space-y-0.5">
        {catalogEntries.map(({ id, label }, index) => (
          <li key={id}>
            <a
              href={`#${id}`}
              onClick={onNavigate ? (event) => onNavigate(event, id) : undefined}
              className="flex items-start gap-2 rounded-md px-2 py-1.5 text-sm text-muted transition-colors hover:bg-page hover:text-accent"
            >
              <span
                aria-hidden="true"
                className="w-6 shrink-0 text-right font-semibold text-accent tabular-nums"
              >
                {String(index + 1).padStart(2, '0')}
              </span>
              {label}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}

export { TableOfContents };
