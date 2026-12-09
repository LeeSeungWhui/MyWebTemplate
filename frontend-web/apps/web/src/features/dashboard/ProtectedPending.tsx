/**
 * 파일명: src/features/dashboard/ProtectedPending.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 보호 페이지 공용 로딩 표시
 */

import { Skeleton } from '@myweb/ui/Skeleton';

/** @description 보호 페이지 로딩 중 접근성 상태와 본문 바로가기 대상 유지 */
function ProtectedPending() {
  return (
    <main id="main-content" tabIndex={-1} className="grid w-full min-w-0 max-w-content gap-4 py-12">
      <p role="status" className="text-sm text-muted">
        작업 공간을 불러오는 중입니다.
      </p>
      <Skeleton />
      <Skeleton />
    </main>
  );
}

export { ProtectedPending };
