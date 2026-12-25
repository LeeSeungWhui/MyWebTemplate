/**
 * 파일명: src/lib/useScrollTabStop.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 내용이 넘친 영역만 키보드로 스크롤할 수 있게 하는 훅
 */

import { type RefCallback, useEffect, useState } from 'react';

/** 스크롤 영역에 연결할 값 */
interface ScrollTabStop {
  /** 스크롤 영역 요소의 연결. 나중에 나타나는 영역도 관찰 */
  attachPanel: RefCallback<HTMLElement>;
  /** 스크롤이 필요할 때만 탭 순서에 포함 */
  tabIndex: 0 | undefined;
}

/**
 * @description 영역이나 첫 내용의 크기가 달라질 때 넘침 여부를 다시 측정
 * @returns 영역 연결 함수와 탭 순서 값
 * @throws 없음
 */
const useScrollTabStop = (): ScrollTabStop => {
  const [panel, attachPanel] = useState<HTMLElement | null>(null);
  const [isScrollable, setIsScrollable] = useState(false);

  /** @description 연결된 영역의 크기 관찰과 해제 */
  useEffect(() => {
    if (!panel) return;
    const observer = new ResizeObserver(() => {
      setIsScrollable(panel.scrollWidth > panel.clientWidth || panel.scrollHeight > panel.clientHeight);
    });
    observer.observe(panel);
    if (panel.firstElementChild) observer.observe(panel.firstElementChild);
    return () => observer.disconnect();
  }, [panel]);

  return { attachPanel, tabIndex: isScrollable ? 0 : undefined };
};

export { useScrollTabStop };
