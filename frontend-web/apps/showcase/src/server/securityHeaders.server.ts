/**
 * 파일명: src/server/securityHeaders.server.ts
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 요청별 nonce와 외부 CSS·동일 호스트 worker 경계
 */

import '@tanstack/react-start/server-only';
import { randomBytes } from 'node:crypto';
import { setResponseHeaders } from '@tanstack/react-start/server';
import { SHOWCASE_ORIGIN } from './origin.server.ts';

/**
 * @description 현재 응답에만 적용할 CSP nonce와 보안 헤더
 * @returns 이 요청의 SSR nonce
 * @throws 없음
 */
const setSecurityHeaders = (): string => {
  const nonce = randomBytes(24).toString('base64');
  const headers = new Headers({
    'Content-Security-Policy': [
      "default-src 'self'",
      `script-src 'self' 'nonce-${nonce}'`,
      "style-src 'self'",
      "style-src-attr 'none'",
      "worker-src 'self'",
      "object-src 'none'",
      "base-uri 'none'",
      "frame-ancestors 'none'",
      "form-action 'self'",
    ].join('; '),
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Cache-Control': 'private, no-store',
  });
  if (SHOWCASE_ORIGIN.startsWith('https:')) headers.set('Strict-Transport-Security', 'max-age=31536000');
  setResponseHeaders(headers);
  return nonce;
};

export { setSecurityHeaders };
