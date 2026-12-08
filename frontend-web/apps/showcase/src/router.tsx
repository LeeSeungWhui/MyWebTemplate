/**
 * 파일명: src/router.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 전역 저장 없는 요청별 Showcase 라우터
 */

import { createRouter, type Router, type RouterHistory } from '@tanstack/react-router';
import { getGlobalStartContext } from '@tanstack/react-start';
import { routeTree } from './routeTree.gen';

type ShowcaseRouter = Router<typeof routeTree, 'never', false, RouterHistory>;

declare module '@tanstack/react-router' {
  interface Register {
    router: ShowcaseRouter;
  }
}

/** @description 서버 요청 문맥의 nonce를 최초 라우터 생성에만 반영 */
function getRouter(): ShowcaseRouter {
  const nonce = import.meta.env.SSR ? getGlobalStartContext()?.cspNonce : undefined;
  return createRouter({ routeTree, ssr: { nonce } });
}

export { getRouter };
