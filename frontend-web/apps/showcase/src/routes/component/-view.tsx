/**
 * 파일명: src/routes/component/-view.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 목차와 33개 Showcase 문서 섹션 조합
 */

import { CatalogHero } from '../../features/catalog/CatalogHero';
import { catalogEntries } from '../../features/catalog/catalogEntries';
import { DocSection } from '../../features/catalog/DocSection';
import { MobileTableOfContents } from '../../features/catalog/MobileTableOfContents';
import { TableOfContents } from '../../features/catalog/TableOfContents';
import { TopButton } from '../../features/catalog/TopButton';

/** @description v1 순서의 목차와 33개 v2 문서·라이브 예제 조합 */
function CatalogView() {
  /* 7. 렌더링 ==== */
  return (
    <main id="main-content" tabIndex={-1} className="mx-auto max-w-[1468px] bg-page text-content">
      <MobileTableOfContents />
      <div className="tablet:flex">
        <aside className="hidden w-64 shrink-0 border-r border-line bg-surface px-4 py-5 tablet:sticky tablet:top-0 tablet:block tablet:h-dvh tablet:overflow-y-auto tablet:overscroll-contain">
          <h2 className="mb-3 px-2 text-xs font-semibold tracking-wide text-muted">목차</h2>
          <TableOfContents />
        </aside>
        <div className="min-w-0 flex-1 space-y-12 px-5 py-8 tablet:space-y-14 tablet:px-8">
          <CatalogHero />
          {catalogEntries.map((entry, index) => (
            <DocSection key={entry.id} entry={entry} number={index + 1} />
          ))}
        </div>
      </div>
      <TopButton />
    </main>
  );
}

export { CatalogView };
