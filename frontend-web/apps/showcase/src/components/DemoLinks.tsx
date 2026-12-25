/**
 * 파일명: src/components/DemoLinks.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 라우터의 타입이 적용된 데모 탐색 목록
 */

import { surfaceClassName } from '@myweb/ui/surfaceClassName';
import { Link } from '@tanstack/react-router';
import { type JSX, useId } from 'react';
import type { DemoLinkItem } from '../fixtures/overview.ts';

/** 데모 탐색 목록 계약 */
interface DemoLinksProps {
  /** 표시할 데모 링크 목록 */
  links: readonly DemoLinkItem[];
}

/**
 * @description 화면 이름, 짧은 설명과 키보드 접근 탐색
 * @param props - 데모 링크 목록
 * @returns 라우터 타입이 적용된 탐색 목록
 * @throws 없음
 */
const DemoLinks = ({ links }: DemoLinksProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */
  const listId = useId();

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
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
                <span aria-hidden="true" className="mb-1 block text-xs font-semibold text-accent tabular-nums">
                  {link.number}
                </span>
              )}
              <span id={titleId} className="block font-semibold">
                {link.title}
              </span>
              <span id={descriptionId} className="mt-1 block text-sm text-muted wrap-break-word break-keep">
                {link.description}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
};

export type { DemoLinkItem };
export { DemoLinks };
