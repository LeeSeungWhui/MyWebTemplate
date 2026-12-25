/**
 * 파일명: src/lib/api/client.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 통신 작업의 공용 계약과 BFF 요청의 성공·오류 분리
 */

import type { QueryClient } from '@tanstack/react-query';
import type { StoreApi } from 'zustand/vanilla';
import type { IdentityChanges } from '../auth/session.ts';
import type { NotificationState } from '../ui/notificationStore.ts';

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

/** 작업 상수 하나가 정하는 통신 사실. 파사드와 BFF 허용 경로가 같은 값을 사용 */
interface ApiOperation {
  /** HTTP 방식 */
  readonly method: 'GET' | 'POST';
  /** 공개 API 경로 또는 BFF 세션 경로 */
  readonly path: string;
  /** BFF 전달 조건: 세션 동작, 인증 없는 공개, 세션 확인 뒤 전달 */
  readonly access: 'session' | 'public' | 'user';
  /** 허용할 검색 조건 이름 */
  readonly query?: readonly string[];
  /** 멱등 키 전달 여부 */
  readonly idempotent?: true;
  /** 본문 금지 여부 */
  readonly bodyless?: true;
}

/** 멱등 요청만 허용하는 헤더 */
interface RetryKey {
  /** 동일 본문 재시도용 식별자 */
  'Idempotency-Key'?: string;
}

/** 파사드가 승인한 전송 값 */
interface RequestParts {
  /** 검색 조건 */
  query?: object;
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

/**
 * @description 고정 BFF 경로에 승인된 검색·본문만 결합하고 오류 정보 투영
 * @param context - 요청별 문맥
 * @param operation - 경로 변수까지 확정한 작업
 * @param request - 업무별 허용값
 * @param signal - 최초 요청 신원과 조회에 귀속된 취소 신호
 * @returns 판정할 HTTP 상태와 JSON
 * @throws 변수가 남은 경로·네트워크 실패·비정상 HTTP 응답·신원 교체
 */
const sendRequest = async (
  context: ApiRouteContext,
  operation: { method: 'GET' | 'POST'; path: string },
  request: RequestParts,
  signal: AbortSignal,
): Promise<HttpReply> => {
  if (/[{}]/.test(operation.path)) throw new Error('Unresolved API path');
  const bffUrl = new URL(`/api/bff${operation.path}`, 'http://bff.invalid');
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

export type { ApiOperation, ApiRouteContext, HttpReply, RequestParts, RetryKey };
export { sendRequest };
