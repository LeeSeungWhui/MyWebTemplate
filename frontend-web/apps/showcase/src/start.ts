/**
 * 파일명: src/start.ts
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 별도 Origin CSRF와 서버 함수 전면 거부
 */

import { createCsrfMiddleware, createMiddleware, createStart } from '@tanstack/react-start';
import { isServerFunctionPath } from './lib/reservedRoutes';
import { setSecurityHeaders } from './server/securityHeaders.server';

const SHOWCASE_ORIGIN = __MYWEB_SHOWCASE_ORIGIN__;

const requestBoundary = createMiddleware().server(({ handlerType, pathname, next }) => {
  const cspNonce = setSecurityHeaders();
  if (handlerType === 'serverFn' || isServerFunctionPath(pathname)) {
    return new Response(null, { status: 404 });
  }
  return next({ context: { cspNonce } });
});

const csrf = createCsrfMiddleware({
  origin: SHOWCASE_ORIGIN,
  /** @description 공개 탐색·리소스를 제외한 변경 요청의 CSRF 검사 */
  filter: ({ request }) => !['GET', 'HEAD', 'OPTIONS'].includes(request.method),
});

const startInstance = createStart(() => ({ requestMiddleware: [requestBoundary, csrf] }));

export { startInstance };
