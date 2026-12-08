/**
 * 파일명: src/components/DemoLinks.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 라우터의 타입이 적용된 데모 탐색 목록
 */

import { Link } from '@tanstack/react-router';
import type { showcaseLinks } from '../fixtures/overview';

type DemoLink = (typeof showcaseLinks)[number];

/** @description 화면 이름, 짧은 설명과 키보드 접근 탐색 */
function DemoLinks({ links }: { links: readonly DemoLink[] }) {
  return (
    <ul className="grid gap-3 tablet:grid-cols-2 desktop:grid-cols-3">
      {links.map((link) => (
        <li key={link.to}>
          <Link
            to={link.to}
            className="block h-full rounded-md border border-line bg-surface p-4 hover:border-accent hover:text-accent"
          >
            <span className="block font-semibold">{link.title}</span>
            <span className="mt-1 block text-sm text-muted wrap-break-word break-keep">
              {link.description}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export { DemoLinks };
