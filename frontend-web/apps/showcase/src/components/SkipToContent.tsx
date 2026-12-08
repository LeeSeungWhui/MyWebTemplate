/**
 * 파일명: src/components/SkipToContent.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 공통 문서의 키보드 본문 이동 링크
 */

/** @description 키보드 포커스를 받으면 드러나는 본문 건너뛰기 링크 */
function SkipToContent() {
  return (
    <a
      className="sr-only focus:not-sr-only focus:absolute focus:start-4 focus:top-4 focus:z-10"
      href="#main-content"
    >
      본문으로 건너뛰기
    </a>
  );
}

export { SkipToContent };
