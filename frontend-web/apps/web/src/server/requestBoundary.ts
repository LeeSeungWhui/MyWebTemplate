/**
 * 파일명: src/server/requestBoundary.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: Node 운영 어댑터가 URL이나 정적 자산을 해석하기 전의 요청 경계
 */

import '@tanstack/react-start/server-only';

import type { IncomingMessage } from 'node:http';
import { rawTargetRejection } from '../lib/api/rawTargetRejection.ts';

/** Node 요청과 응답 묶음 */
interface NodeExchange {
  /** 정규화하지 않은 최초 요청 */
  req: IncomingMessage;
}

/** Nitro Node 서버가 붙이는 실행 환경 */
interface NodeRuntime {
  /** 원본 Node 요청 */
  node?: NodeExchange;
}

/** 실행 환경이 붙은 요청 */
interface NodeRequest extends Request {
  /** Node 서버에서만 존재하는 실행 환경 */
  runtime?: NodeRuntime;
}

/**
 * @description 최초 Node 요청의 원문을 검사하고 거절 응답에 원문 미포함
 * @param request - Node 어댑터가 전달한 요청
 * @returns 거절 응답 또는 통과 표시
 * @throws 없음
 */
const rejectRawRequest = (request: Request): Response | undefined => {
  const rawTarget = (request as NodeRequest).runtime?.node?.req.url;
  const rejectionStatus = rawTargetRejection(rawTarget ?? '');
  if (rejectionStatus) {
    return new Response(null, { status: rejectionStatus, headers: { 'Cache-Control': 'private, no-store' } });
  }
  return undefined;
};

export { rejectRawRequest };
