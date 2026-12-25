/**
 * 파일명: src/router.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 전역 저장 없는 요청별 Showcase 라우터
 */

import { createRouter, type Router, type RouterHistory } from '@tanstack/react-router';
import { getGlobalStartContext } from '@tanstack/react-start';
import { routeTree } from './routeTree.gen.ts';

/** Showcase 생성 라우터 계약 */
interface ShowcaseRouter extends Router<typeof routeTree, 'never', false, RouterHistory> {}

/**
 * @description 서버 요청 문맥의 nonce를 최초 라우터 생성에만 반영
 * @returns 요청별 Showcase 라우터
 * @throws 없음
 */
const getRouter = (): ShowcaseRouter => {
  const nonce = import.meta.env.SSR ? getGlobalStartContext()?.cspNonce : undefined;
  return createRouter({ routeTree, ssr: { nonce } });
};

export type { ShowcaseRouter };
export { getRouter };
