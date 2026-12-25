/**
 * 파일명: src/start.ts
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: Core Start의 CSRF 등록, 서버 함수 거부 및 nonce 요청 문맥
 */

import { createCsrfMiddleware, createMiddleware, createStart } from '@tanstack/react-start';
import { setResponseHeader } from '@tanstack/react-start/server';
import { resolvePublicOrigin } from './lib/api/resolvePublicOrigin.ts';
import { setSecurityHeaders } from './server/securityHeaders.server.ts';

const SERVER_FUNCTION_PREFIX = '/_serverFn';
const PUBLIC_ORIGIN = resolvePublicOrigin(
  import.meta.env.SSR ? process.env.PUBLIC_ORIGIN : undefined,
  import.meta.env.SSR && process.env.APP_ENV === 'prod',
);

const requestBoundary = createMiddleware().server(({ handlerType, pathname, next: nextHandler }) => {
  const cspNonce = setSecurityHeaders();
  if (pathname === '/reset-password' || pathname === '/reset-password/') {
    setResponseHeader('referrer-policy', 'no-referrer');
  }
  if (handlerType === 'serverFn' || pathname === SERVER_FUNCTION_PREFIX) {
    return new Response(null, { status: 404 });
  }
  return nextHandler({ context: { cspNonce } });
});

const csrf = createCsrfMiddleware({
  origin: PUBLIC_ORIGIN,
  /** @description 공개 문서와 수동 Origin 검사 BFF를 제외한 RPC 경계 */
  filter: ({ handlerType }) => handlerType === 'serverFn',
});

const startInstance = createStart(() => ({ requestMiddleware: [requestBoundary, csrf] }));

export { startInstance };
