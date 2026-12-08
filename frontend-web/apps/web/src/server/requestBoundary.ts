/**
 * 파일명: src/server/requestBoundary.ts
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: Node 운영 어댑터가 URL이나 정적 자산을 해석하기 전의 요청 경계
 */

import '@tanstack/react-start/server-only';

import type { ServerRequest } from 'srvx';
import { rawTargetRejection } from '../lib/api/requestTarget.ts';

/** @description 최초 Node 요청의 원문을 검사하고 거절 응답에 원문 미포함 */
function rejectRawRequest(request: Request): Response | undefined {
  const rawTarget = (request as ServerRequest).runtime?.node?.req.url;
  const status = rawTargetRejection(rawTarget ?? '');
  if (status)
    return new Response(null, { status, headers: { 'Cache-Control': 'private, no-store' } });
  return undefined;
}

export { rejectRawRequest };
