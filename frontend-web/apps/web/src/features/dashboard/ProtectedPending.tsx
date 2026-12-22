/**
 * 파일명: src/features/dashboard/ProtectedPending.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 보호 페이지 공용 로딩 표시
 */

import { Skeleton } from '@myweb/ui/Skeleton';
import type { JSX } from 'react';

/**
 * @description 보호 페이지 로딩 중 접근성 상태와 본문 바로가기 대상 유지
 * @returns 본문 바로가기 대상이 유지되는 로딩 표시
 * @throws 없음
 */
const ProtectedPending = (): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="w-full min-w-0 max-w-content space-y-5 py-4 tablet:space-y-6 tablet:py-6 desktop:py-8"
    >
      <p role="status" className="text-sm text-muted">
        작업 공간을 불러오는 중입니다.
      </p>
      <div className="grid grid-cols-2 gap-3 tablet:grid-cols-4">
        <Skeleton size="summary" />
        <Skeleton size="summary" />
        <Skeleton size="summary" />
        <Skeleton size="summary" />
      </div>
      <div className="grid gap-2">
        <Skeleton size="row" />
        <Skeleton size="row" />
        <Skeleton size="row" />
      </div>
    </main>
  );
};

export { ProtectedPending };
