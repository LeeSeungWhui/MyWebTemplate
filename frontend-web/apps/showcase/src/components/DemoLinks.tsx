/**
 * 파일명: src/components/DemoLinks.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 라우터의 타입이 적용된 데모 탐색 목록
 */

import { surfaceClassName } from '@myweb/ui/Card';
import { Link } from '@tanstack/react-router';
import { useId } from 'react';
import type { showcaseLinks } from '../fixtures/overview';

type DemoLink = (typeof showcaseLinks)[number];

/** @description 화면 이름, 짧은 설명과 키보드 접근 탐색 */
function DemoLinks({ links }: { links: readonly DemoLink[] }) {
  const listId = useId();
  return (
    <ul className="grid gap-3 tablet:grid-cols-2 desktop:grid-cols-3">
      {links.map((link, index) => {
        const titleId = `${listId}-${index}-title`;
        const descriptionId = `${listId}-${index}-description`;
        return (
          <li key={link.to}>
            <Link
              to={link.to}
              aria-labelledby={titleId}
              aria-describedby={descriptionId}
              className={`block h-full p-4 transition-colors hover:border-accent hover:text-accent ${surfaceClassName}`}
            >
              {'number' in link && (
                <span
                  aria-hidden="true"
                  className="mb-1 block text-xs font-semibold text-accent tabular-nums"
                >
                  {link.number}
                </span>
              )}
              <span id={titleId} className="block font-semibold">
                {link.title}
              </span>
              <span
                id={descriptionId}
                className="mt-1 block text-sm text-muted wrap-break-word break-keep"
              >
                {link.description}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export { DemoLinks };
