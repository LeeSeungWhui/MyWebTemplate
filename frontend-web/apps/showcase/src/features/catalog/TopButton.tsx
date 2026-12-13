/**
 * 파일명: src/features/catalog/TopButton.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 긴 카탈로그에서 문서 시작점으로 돌아가는 이동 버튼
 */

import { Icon } from '@myweb/ui/Icon';
import { type JSX, useEffect, useState } from 'react';

/**
 * @description 스크롤 위치에 따라 노출하는 최상단 바로가기
 * @returns 조건부로 표시되는 문서 상단 이동 버튼
 * @throws 없음
 */
const TopButton = (): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */
  const [isVisible, setIsVisible] = useState(false);

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */
  /**
   * @description 콘텐츠 시작점에 포커스를 옮기고 모션 선호에 맞춰 상단 이동
   * @returns 없음
   * @throws 없음
   */
  const handleScrollToTop = (): void => {
    document.getElementById('main-content')?.focus({ preventScroll: true });
    const isReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: isReducedMotion ? 'auto' : 'smooth' });
  };

  /* 6. useEffect ================================================================================================================== */
  /** @description 300px를 넘긴 스크롤에서만 상단 이동 버튼 노출 */
  useEffect(() => {
    /**
     * @description 페이지 위치에 맞춘 버튼 가시 상태 갱신
     * @returns 없음
     * @throws 없음
     */
    const handleTrackScroll = (): void => {
      setIsVisible(window.scrollY > 300);
    };
    handleTrackScroll();
    window.addEventListener('scroll', handleTrackScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleTrackScroll);
  }, []);

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <button
      type="button"
      aria-label="맨 위로 이동"
      hidden={!isVisible}
      onClick={handleScrollToTop}
      className="fixed right-5 bottom-5 z-[5] inline-flex size-11 items-center justify-center rounded-full border border-transparent bg-accent text-heading leading-none text-on-accent shadow-lg transition-all hover:bg-accent-hover motion-safe:hover:-translate-y-0.5"
    >
      <Icon name="up" />
    </button>
  );
};

export { TopButton };
