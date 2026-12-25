/**
 * 파일명: src/router.d.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 생성 라우터와 조회·뮤테이션 메타 타입 등록
 */

import type { MyWebRouter } from './router.tsx';

declare module '@tanstack/react-router' {
  interface Register {
    /** 등록된 Core 라우터 타입 */
    router: MyWebRouter;
  }
}

declare module '@tanstack/react-query' {
  interface Register {
    /** 공용 조회 메타 */
    queryMeta: {
      /** 화면이 오류를 직접 표시해 중앙 알람을 생략하는지 여부 */
      inlineError?: boolean;
    };
    /** 공용 뮤테이션 메타 */
    mutationMeta: {
      /** 동시 로딩 표시 여부 */
      showLoading?: boolean;
      /** 화면이 오류를 직접 표시해 중앙 알람을 생략하는지 여부 */
      inlineError?: boolean;
    };
  }
}
