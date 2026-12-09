/**
 * 파일명: src/features/catalog/TableOfContents.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: v1 순서를 유지하는 앵커 기반 목차
 */

import { type MouseEvent, useEffect } from 'react';
import { useEasyObjRef } from '../../lib/easy/useEasyObjRef';
import { catalogEntries } from './catalogEntries';

type TableOfContentsProps = {
  onNavigate?: (event: MouseEvent<HTMLAnchorElement>, id: string) => void;
};

/** @description 문서 순서와 동일한 번호·섹션 앵커 표시 */
function TableOfContents({ onNavigate }: TableOfContentsProps) {
  const [ui, uiRef] = useEasyObjRef(() => ({ activeId: '' }));
  const uiObj = uiRef.current;

  /** @description 주소 해시와 화면 상단에 보이는 섹션을 목차 현재 위치에 반영 */
  useEffect(() => {
    const sections = catalogEntries
      .map(({ id }) => document.getElementById(id))
      .filter((section) => section !== null);
    const visible = new Set<Element>();
    const uiObj = uiRef.current;

    /** @description 초기 진입과 브라우저 히스토리의 카탈로그 앵커 반영 */
    function syncHash(): void {
      const id = window.location.hash.slice(1);
      uiObj.activeId = catalogEntries.some((entry) => entry.id === id)
        ? id
        : (sections.find((section) => visible.has(section))?.id ?? '');
    }

    syncHash();
    window.addEventListener('hashchange', syncHash);
    const observer = new IntersectionObserver(
      (entries) => {
        for (const { target, isIntersecting } of entries) {
          if (isIntersecting) visible.add(target);
          else visible.delete(target);
        }
        uiObj.activeId = sections.find((section) => visible.has(section))?.id ?? '';
      },
      { rootMargin: '-80px 0px 0px' },
    );
    for (const section of sections) observer.observe(section);
    return () => {
      observer.disconnect();
      window.removeEventListener('hashchange', syncHash);
    };
  }, [uiRef]);

  /** @description 수정 키 없는 일반 목차 선택을 스크롤 관찰 전에도 표시 */
  function navigate(event: MouseEvent<HTMLAnchorElement>, id: string): void {
    if (!event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey) uiObj.activeId = id;
    onNavigate?.(event, id);
  }

  return (
    <nav aria-label="컴포넌트 목차">
      <ol className="space-y-0.5">
        {catalogEntries.map(({ id, label }, index) => (
          <li key={id}>
            <a
              href={`#${id}`}
              onClick={(event) => navigate(event, id)}
              aria-current={ui.activeId === id ? 'location' : undefined}
              className="relative flex items-start gap-2 rounded-md px-2 py-1.5 text-sm text-muted transition-colors before:absolute before:inset-y-1 before:start-0 before:w-[3px] before:rounded-full hover:bg-surface-subtle hover:text-accent aria-[current=location]:bg-accent-soft aria-[current=location]:font-semibold aria-[current=location]:text-accent aria-[current=location]:before:bg-accent"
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
