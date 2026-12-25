/**
 * 파일명: src/routes/component/-view.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 목차와 33개 Showcase 문서 섹션 조합
 */

import type { JSX } from 'react';
import { CatalogHero } from '../../features/catalog/CatalogHero.tsx';
import { catalogEntryList } from '../../features/catalog/catalogEntries.ts';
import { DocSection } from '../../features/catalog/DocSection.tsx';
import { MobileTableOfContents } from '../../features/catalog/MobileTableOfContents.tsx';
import { TableOfContents } from '../../features/catalog/TableOfContents.tsx';
import { TopButton } from '../../features/catalog/TopButton.tsx';

/**
 * @description v1 순서의 목차와 33개 v2 문서·라이브 예제 조합
 * @returns 컴포넌트 카탈로그 문서 화면
 * @throws 없음
 */
const CatalogView = (): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-shell px-5 tablet:px-8">
      <MobileTableOfContents />
      <div className="tablet:flex">
        <aside className="hidden w-64 shrink-0 border-r border-line px-6 py-5 tablet:sticky tablet:top-0 tablet:block tablet:h-dvh tablet:overflow-y-auto tablet:overscroll-contain">
          <h2 className="mb-3 px-2 text-xs font-semibold tracking-normal text-muted">목차</h2>
          <TableOfContents />
        </aside>
        <div className="min-w-0 flex-1 space-y-12 py-8 tablet:space-y-14 tablet:pl-8">
          <CatalogHero />
          {catalogEntryList.map((entry, index) => (
            <DocSection key={entry.id} entry={entry} number={index + 1} />
          ))}
        </div>
      </div>
      <TopButton />
    </main>
  );
};

export { CatalogView };
