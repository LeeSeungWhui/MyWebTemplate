/**
 * 파일명: src/router.d.ts
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 생성 Showcase 라우터 타입 등록
 */

import type { ShowcaseRouter } from './router';

declare module '@tanstack/react-router' {
  interface Register {
    /** 등록된 Showcase 라우터 타입 */
    router: ShowcaseRouter;
  }
}
