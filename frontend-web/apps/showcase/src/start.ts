/**
 * 파일명: src/start.ts
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 별도 Origin CSRF와 서버 함수 전면 거부
 */

import { createCsrfMiddleware, createMiddleware, createStart } from '@tanstack/react-start';
import { isServerFunctionPath } from './lib/reservedRoutes.ts';
import { setSecurityHeaders } from './server/securityHeaders.server.ts';

const SHOWCASE_ORIGIN = __MYWEB_SHOWCASE_ORIGIN__;

/**
 * @description 요청별 CSP nonce 주입과 Start RPC 경로 전면 차단
 * @param context - 핸들러 종류·경로·다음 미들웨어
 * @returns 보안 헤더가 적용된 다음 응답
 * @throws 없음
 */
const requestBoundary = createMiddleware().server(({ handlerType, pathname, next: proceed }) => {
  const cspNonce = setSecurityHeaders();
  if (handlerType === 'serverFn' || isServerFunctionPath(pathname)) {
    return new Response(null, { status: 404 });
  }
  return proceed({ context: { cspNonce } });
});

const csrf = createCsrfMiddleware({
  origin: SHOWCASE_ORIGIN,
  /** @description 공개 탐색·리소스를 제외한 변경 요청의 CSRF 검사 */
  filter: ({ request }) => !['GET', 'HEAD', 'OPTIONS'].includes(request.method),
});

const startInstance = createStart(() => ({ requestMiddleware: [requestBoundary, csrf] }));

export { startInstance };
