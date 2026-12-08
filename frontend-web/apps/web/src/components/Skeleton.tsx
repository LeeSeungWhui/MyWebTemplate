/**
 * 파일명: src/components/Skeleton.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 레이아웃 자리 유지 표시
 */

/** @description 보조 기술에는 숨기고 움직임 선호를 따르는 자리 표시 */
function Skeleton() {
  return (
    <div aria-hidden="true" className="h-6 w-full rounded-md bg-line motion-safe:animate-pulse" />
  );
}

export { Skeleton };
