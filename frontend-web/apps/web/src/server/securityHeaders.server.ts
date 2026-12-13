/**
 * 파일명: src/server/securityHeaders.server.ts
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: SSR 요청별 nonce와 보안 응답 헤더 설정
 */

import '@tanstack/react-start/server-only';

import { randomBytes } from 'node:crypto';
import { setResponseHeaders } from '@tanstack/react-start/server';

/**
 * @description 요청마다 새로 발급한 CSP nonce와 문서 응답 보안 정책
 * @returns 요청별 CSP nonce
 * @throws 없음
 */
const setSecurityHeaders = (): string => {
  const cspNonce = randomBytes(24).toString('base64');
  setResponseHeaders(
    new Headers({
      'Content-Security-Policy': [
        "default-src 'self'",
        `script-src 'self' 'nonce-${cspNonce}'`,
        "style-src 'self'",
        "object-src 'none'",
        "base-uri 'none'",
        "frame-ancestors 'none'",
        "form-action 'self'",
      ].join('; '),
      'Strict-Transport-Security': 'max-age=31536000',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Cache-Control': 'private, no-store',
    }),
  );
  return cspNonce;
};

export { setSecurityHeaders };
