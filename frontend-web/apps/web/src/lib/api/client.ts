/**
 * 파일명: src/lib/api/client.ts
 * 작성자: LSH
 * 갱신일: 2026-12-16
 * 설명: 요청별 고정 BFF 전송과 성공·오류 분리
 */

import type { QueryClient } from '@tanstack/react-query';
import { createIsomorphicFn } from '@tanstack/react-start';
import { appendResponseHeader, getRequest, setResponseStatus } from '@tanstack/react-start/server';
import type { StoreApi } from 'zustand/vanilla';
import { forwardBff } from '../../server/bffTransport.server';
import type { IdentityChanges } from '../auth/session';
import type { NotificationState } from '../ui/notificationStore';
import type { QueryArguments } from './queryKey';

/** 라우터 공용 API 문맥 */
interface ApiRouteContext {
  /** 요청별 Query 캐시 */
  queryClient: QueryClient;
  /** 현재 라우터의 BFF 전송 경계 */
  apiClient: (request: Request) => Promise<Response>;
  /** 신원 변경 통지 */
  identityChanges: IdentityChanges;
  /** 요청 트리 알림 스토어 */
  notificationStore: StoreApi<NotificationState>;
}

/** 파사드가 승인한 전송 값 */
interface RequestParts extends QueryArguments {
  /** 명시적으로 선택한 JSON 본문 */
  body?: object;
  /** 가입·신규 업무의 동일 제출 재시도 키 */
  idempotencyKey?: string;
}

/** 작업별 판정 전 HTTP 응답 */
interface HttpReply {
  /** HTTP 응답 상태 */
  status: number;
  /** 응답 JSON 또는 본문 없음 */
  payload: unknown;
}

const transport = createIsomorphicFn()
  .server(async (request: Request): Promise<Response> => {
    const inboundRequest = getRequest();
    const bffResponse = await forwardBff(request, inboundRequest);
    const cookieList = bffResponse.headers.getSetCookie();
    if (cookieList.length) appendResponseHeader('set-cookie', cookieList);
    if (bffResponse.status === 503 && new URL(inboundRequest.url).pathname !== '/') {
      setResponseStatus(503);
    }
    return bffResponse;
  })
  .client(async (request: Request): Promise<Response> => {
    if (request.method !== 'GET' && request.method !== 'POST') {
      return Response.json(
        {
          status: false,
          message: '요청을 처리하지 못했습니다.',
          code: 'BFF_405',
          requestId: null,
        },
        { status: 405, headers: { 'cache-control': 'private, no-store' } },
      );
    }
    const { pathname, search } = new URL(request.url);
    const requestBody = request.body ? await request.arrayBuffer() : undefined;
    return fetch(pathname + search, {
      method: request.method,
      headers: request.headers,
      body: requestBody,
      signal: request.signal,
      credentials: 'same-origin',
      redirect: 'error',
    });
  });

/**
 * @description 고정 BFF 경로에 승인된 경로·검색·본문만 결합하고 오류 정보 투영
 * @param context - 요청별 문맥
 * @param operation - 등록한 작업
 * @param request - 업무별 허용값
 * @param signal - 최초 요청 신원과 조회에 귀속된 취소 신호
 * @returns 판정할 HTTP 상태와 JSON
 * @throws 네트워크 실패·비정상 HTTP 응답·신원 교체
 */
const sendRequest = async (
  context: ApiRouteContext,
  operation: { method: 'GET' | 'POST'; path: string },
  request: RequestParts,
  signal: AbortSignal,
): Promise<HttpReply> => {
  if (
    request.path &&
    (!/^\/api\/v1\/dashboard\/\{dataNo\}(?:\/(?:update|delete))?$/.test(operation.path) ||
      !Number.isSafeInteger(request.path.dataNo) ||
      request.path.dataNo <= 0 ||
      'dataId' in request.path)
  )
    throw new Error('Invalid task path');
  const path = request.path ? operation.path.replace('{dataNo}', String(request.path.dataNo)) : operation.path;
  if (/[{}]/.test(path)) throw new Error('Unresolved API path');
  const bffUrl = new URL(`/api/bff${path}`, 'http://bff.invalid');
  if (request.query) {
    for (const [field, value] of Object.entries(request.query)) {
      if (value != null) bffUrl.searchParams.set(field, String(value));
    }
  }
  const headers = new Headers();
  if (request.body) headers.set('content-type', 'application/json');
  if (request.idempotencyKey) headers.set('idempotency-key', request.idempotencyKey);
  signal.throwIfAborted();
  try {
    const requestBody = request.body ? JSON.stringify(request.body) : undefined;
    const bffRequest =
      operation.method === 'POST'
        ? new Request(bffUrl, {
            method: 'POST',
            headers,
            signal,
            body: requestBody,
          })
        : new Request(bffUrl, { method: 'GET', headers, signal });
    const bffResponse = await context.apiClient(bffRequest);
    signal.throwIfAborted();
    if (bffResponse.status === 204) return { status: 204, payload: undefined };
    const replyBody: unknown = await bffResponse.json().catch(() => undefined);
    signal.throwIfAborted();
    if (bffResponse.ok) return { status: bffResponse.status, payload: replyBody };
    const retryHeader = bffResponse.headers.get('retry-after');
    const retryAfter = retryHeader && /^\d+$/.test(retryHeader) ? Number(retryHeader) : undefined;
    const httpStatus = bffResponse.status;
    if (!replyBody || typeof replyBody !== 'object') throw { httpStatus, retryAfter };
    throw {
      httpStatus,
      retryAfter,
      code: 'code' in replyBody ? replyBody.code : undefined,
      message: 'message' in replyBody ? replyBody.message : undefined,
      requestId: 'requestId' in replyBody ? replyBody.requestId : undefined,
      status: 'status' in replyBody ? replyBody.status : undefined,
    };
  } catch (error) {
    signal.throwIfAborted();
    throw error;
  }
};

export type { ApiRouteContext, HttpReply, RequestParts };
export { sendRequest, transport };
