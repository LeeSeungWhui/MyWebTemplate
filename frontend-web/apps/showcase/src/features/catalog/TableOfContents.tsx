/**
 * 파일명: src/features/catalog/TableOfContents.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 카탈로그 순서를 따르는 앵커 기반 목차
 */

import { type JSX, type MouseEvent, useEffect, useState } from 'react';
import { catalogEntryList } from './catalogEntries.ts';

/** 목차 계약 */
interface TableOfContentsProps {
  /** 목차 선택 처리 */
  onNavigate?: (event: MouseEvent<HTMLAnchorElement>, id: string) => void;
}

/**
 * @description 문서 순서와 동일한 번호·섹션 앵커 표시
 * @param props - 선택 처리
 * @returns 현재 위치를 표시하는 카탈로그 목차
 * @throws 없음
 */
const TableOfContents = ({ onNavigate }: TableOfContentsProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */
  const [activeSectionId, setActiveSectionId] = useState('');

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */
  /**
   * @description 수정 키 없는 일반 목차 선택을 스크롤 관찰 전에도 표시
   * @param event - 목차 링크 클릭 이벤트
   * @param id - 선택한 섹션 식별자
   * @returns 없음
   * @throws 없음
   */
  const handleNavigate = (event: MouseEvent<HTMLAnchorElement>, id: string): void => {
    if (!event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey) setActiveSectionId(id);
    onNavigate?.(event, id);
  };

  /* 6. useEffect ================================================================================================================== */
  /** @description 주소 해시와 화면 상단에 보이는 섹션을 목차 현재 위치에 반영 */
  useEffect(() => {
    const sectionList = catalogEntryList
      .map(({ id }) => document.getElementById(id))
      .filter((section) => section !== null);
    const visibleSectionList = new Set<Element>();

    /**
     * @description 초기 진입과 브라우저 히스토리의 카탈로그 앵커 반영
     * @returns 없음
     * @throws 없음
     */
    const handleSyncHash = (): void => {
      const hashId = window.location.hash.slice(1);
      setActiveSectionId(
        catalogEntryList.some((entry) => entry.id === hashId)
          ? hashId
          : (sectionList.find((section) => visibleSectionList.has(section))?.id ?? ''),
      );
    };

    handleSyncHash();
    window.addEventListener('hashchange', handleSyncHash);
    let observer: IntersectionObserver | undefined;
    let margin: number | undefined;

    /**
     * @description 화면 크기와 사용자 글꼴에 맞춰 실제 앵커 여백으로 관찰 영역 갱신
     * @returns 없음
     * @throws 없음
     */
    const observeSections = (): void => {
      const firstSection = sectionList[0];
      if (!firstSection) return;
      const offset = Number.parseFloat(getComputedStyle(firstSection).scrollMarginTop) || 0;
      if (offset === margin) return;
      margin = offset;
      observer?.disconnect();
      visibleSectionList.clear();
      observer = new IntersectionObserver(
        (entries) => {
          for (const { target: sectionElement, isIntersecting: isSectionVisible } of entries) {
            if (isSectionVisible) visibleSectionList.add(sectionElement);
            else visibleSectionList.delete(sectionElement);
          }
          setActiveSectionId(sectionList.find((section) => visibleSectionList.has(section))?.id ?? '');
        },
        { rootMargin: `-${offset}px 0px 0px` },
      );
      for (const section of sectionList) observer.observe(section);
    };
    observeSections();
    const sectionResize = new ResizeObserver(observeSections);
    if (sectionList[0]) sectionResize.observe(sectionList[0]);
    window.addEventListener('resize', observeSections);
    return () => {
      observer?.disconnect();
      sectionResize.disconnect();
      window.removeEventListener('resize', observeSections);
      window.removeEventListener('hashchange', handleSyncHash);
    };
  }, []);

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <nav aria-label="컴포넌트 목차">
      <ol className="space-y-0.5">
        {catalogEntryList.map(({ id, label }, index) => (
          <li key={id}>
            <a
              href={`#${id}`}
              aria-current={activeSectionId === id ? 'location' : undefined}
              onClick={(event) => handleNavigate(event, id)}
              className="relative flex items-start gap-2 rounded-md px-2 py-1.5 text-sm text-muted transition-colors before:absolute before:inset-y-1 before:start-0 before:w-[0.1875rem] before:rounded-full hover:bg-surface-subtle hover:text-accent aria-[current=location]:bg-accent-soft aria-[current=location]:font-semibold aria-[current=location]:text-accent aria-[current=location]:before:bg-accent"
            >
              <span aria-hidden="true" className="w-6 shrink-0 text-right font-semibold text-accent tabular-nums">
                {String(index + 1).padStart(2, '0')}
              </span>
              {label}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
};

export { TableOfContents };
