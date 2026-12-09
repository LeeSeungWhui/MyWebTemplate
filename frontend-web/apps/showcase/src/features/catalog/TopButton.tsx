/**
 * 파일명: src/features/catalog/TopButton.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 긴 카탈로그에서 문서 시작점으로 돌아가는 이동 버튼
 */

import { useEffect } from 'react';
import { Icon } from '../../components/Icon';
import { useEasyObjRef } from '../../lib/easy/useEasyObjRef';

/** @description 스크롤 위치에 따라 노출하는 최상단 바로가기 */
function TopButton() {
  const [ui, uiRef] = useEasyObjRef(() => ({ visible: false }));

  /** @description 300px를 넘긴 스크롤에서만 상단 이동 버튼 노출 */
  useEffect(() => {
    const uiObj = uiRef.current;

    /** @description 페이지 위치에 맞춘 버튼 가시 상태 갱신 */
    function trackScroll(): void {
      uiObj.visible = window.scrollY > 300;
    }
    trackScroll();
    window.addEventListener('scroll', trackScroll, { passive: true });
    return () => window.removeEventListener('scroll', trackScroll);
  }, [uiRef]);

  /** @description 콘텐츠 시작점에 포커스를 옮기고 모션 선호에 맞춰 상단 이동 */
  function scrollToTop(): void {
    document.getElementById('main-content')?.focus({ preventScroll: true });
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
  }

  return (
    <button
      type="button"
      aria-label="맨 위로 이동"
      hidden={!ui.visible}
      onClick={scrollToTop}
      className="fixed right-5 bottom-5 z-[5] inline-flex size-11 items-center justify-center rounded-full border border-transparent bg-accent text-heading leading-none text-on-accent shadow-lg transition-all hover:bg-accent-hover motion-safe:hover:-translate-y-0.5"
    >
      <Icon name="up" />
    </button>
  );
}

export { TopButton };
