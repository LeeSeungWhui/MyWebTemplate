/**
 * 파일명: src/server/bffTransport.server.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 고정 업스트림, 요청별 세션 및 허용 헤더를 통한 BFF 전송
 */

import '@tanstack/react-start/server-only';

import { getRequestIP } from '@tanstack/react-start/server';
import { createHopHeaders, resolveClientIp } from './hopSignature.server.ts';
import { logBffFailure } from './logger.server.ts';
import { PASSWORD_CHANGE_PATH, PUBLIC_ORIGIN, resolveBffTarget } from './originPolicy.server.ts';
import {
  authorizeSession,
  expireSid,
  isSafeMessage,
  loginSession,
  readSid,
  revokeSession,
} from './sessionAuth.server.ts';

const SAFE_ERROR_CODE = /^[A-Z][A-Z0-9_]{2,63}$/;
const REQUEST_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const TASK_WRITE_PATH = '/api/v1/task';
const SIGNUP_WRITE_PATH = '/api/v1/auth/signup';

/** 승인된 업스트림 오류 봉투 */
interface SafeError {
  /** 승인된 오류 코드 */
  code: string;
  /** 안전한 사용자 문구 */
  message: string;
  /** 상관된 요청 식별자 */
  requestId: string;
}

/** 업스트림 오류 봉투 판독 값 */
interface UpstreamErrorEnvelope {
  /** 오류 봉투 상태 */
  status?: unknown;
  /** 오류 코드 */
  code?: unknown;
  /** 사용자 문구 */
  message?: unknown;
  /** 요청 식별자 */
  requestId?: unknown;
}

/** BFF Hop 요청 문맥 */
interface BffHop {
  /** 정규화된 클라이언트 IP */
  clientIp: string | undefined;
  /** 수신 취소 신호 */
  signal: AbortSignal;
}

/**
 * @description 원본 업스트림 내용과 무관한 안전한 HTTP 오류 응답
 * @param status - 반환 HTTP 상태
 * @param headers - 재사용할 안전한 응답 헤더
 * @param projected - 승인된 업스트림 오류 봉투
 * @returns 안전한 오류 응답
 * @throws 없음
 */
const bffError = (status: number, headers = new Headers(), projected?: SafeError): Response => {
  headers.set('cache-control', 'private, no-store');
  if (projected) headers.set('x-request-id', projected.requestId);
  const code = projected?.code ?? (status === 401 ? 'BFF_AUTH_REQUIRED' : `BFF_${status}`);
  return Response.json(
    {
      status: false,
      message:
        projected?.message ??
        (status === 503 ? '서비스에 일시적으로 연결할 수 없습니다.' : '요청을 처리하지 못했습니다.'),
      code,
      requestId: headers.get('x-request-id'),
    },
    { status, headers },
  );
};

/**
 * @description 업스트림 제한 응답의 정수 지연 시간만 허용
 * @param retryAfterValue - 업스트림 재시도 헤더
 * @param headers - 재사용할 응답 헤더
 * @returns 없음
 * @throws 없음
 */
const copyRetryAfter = (retryAfterValue: string | null | undefined, headers: Headers): void => {
  if (retryAfterValue && /^\d+$/.test(retryAfterValue)) headers.set('retry-after', retryAfterValue);
};

/**
 * @description 실패 응답에서 재사용해도 안전한 프로토콜 헤더만 보존
 * @param upstream - 업스트림 응답
 * @param headers - 재사용할 응답 헤더
 * @returns 없음
 * @throws 없음
 */
const copySafeUpstreamHeaders = (upstream: Response, headers: Headers): void => {
  copyRetryAfter(upstream.headers.get('retry-after'), headers);
  const allowHeader = upstream.headers.get('allow');
  if (allowHeader && /^[A-Z]+(?:, [A-Z]+)*$/.test(allowHeader)) headers.set('allow', allowHeader);
  const challengeHeader = upstream.headers.get('www-authenticate');
  if (upstream.status === 401 && challengeHeader?.toLowerCase() === 'bearer') headers.set('www-authenticate', 'Bearer');
};

/**
 * @description 상관된 요청 ID와 안전한 코드·사용자 메시지를 가진 오류 봉투만 승인
 * @param value - 업스트림 JSON 값
 * @param requestId - 전송한 요청 식별자
 * @returns 승인된 오류 봉투 또는 거부 표시
 * @throws 없음
 */
const readSafeErrorEnvelope = (value: unknown, requestId: string | null | undefined): SafeError | undefined => {
  if (!requestId || !REQUEST_ID.test(requestId)) return undefined;
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const envelope = value as UpstreamErrorEnvelope;
  if (envelope.status !== false) return undefined;
  if (typeof envelope.code !== 'string' || !SAFE_ERROR_CODE.test(envelope.code)) return undefined;
  if (typeof envelope.message !== 'string') return undefined;
  const message = envelope.message.trim();
  if (!isSafeMessage(message)) return undefined;
  if (envelope.requestId !== requestId) return undefined;
  return { code: envelope.code, message, requestId };
};

/**
 * @description 원본 본문을 노출하지 않는 승인된 오류 봉투 투영
 * @param upstream - 실패한 업스트림 응답
 * @param headers - 상관된 요청 ID가 담긴 응답 헤더
 * @returns 승인된 오류 봉투 또는 거부 표시
 * @throws 없음
 */
const projectBackendError = async (upstream: Response, headers: Headers): Promise<SafeError | undefined> => {
  const contentType = upstream.headers.get('content-type');
  if (contentType?.split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
    await upstream.body?.cancel();
    return undefined;
  }
  let upstreamValue: unknown;
  try {
    upstreamValue = await upstream.json();
  } catch {
    return undefined;
  }
  return readSafeErrorEnvelope(upstreamValue, headers.get('x-request-id'));
};

/**
 * @description 공개 API 응답의 상태, 승인된 오류 봉투 또는 JSON 본문만 전달
 * @param upstream - 업스트림 응답
 * @param headers - 재사용할 응답 헤더
 * @returns BFF 응답
 * @throws 없음
 */
const toBffResponse = async (upstream: Response, headers: Headers): Promise<Response> => {
  if (upstream.status < 200 || (upstream.status >= 300 && upstream.status < 400) || upstream.status >= 600) {
    await upstream.body?.cancel();
    return bffError(502, headers);
  }
  if (!upstream.ok) {
    copySafeUpstreamHeaders(upstream, headers);
    const projectedError = await projectBackendError(upstream, headers);
    if (projectedError) {
      return Response.json(
        {
          status: false,
          code: projectedError.code,
          message: projectedError.message,
          requestId: projectedError.requestId,
        },
        { status: upstream.status, headers },
      );
    }
    logBffFailure('unsafe-upstream-error');
    return bffError(upstream.status, headers);
  }
  if (upstream.status === 204) return new Response(null, { status: 204, headers });
  const contentType = upstream.headers.get('content-type');
  if (contentType?.split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
    await upstream.body?.cancel();
    logBffFailure('invalid-upstream-response');
    return bffError(502, headers);
  }
  headers.set('content-type', contentType);
  return new Response(upstream.body, { status: upstream.status, headers });
};

/**
 * @description 원본 경로, 명시적인 세션 동작 및 요청별 Bearer를 통한 호출
 * @param request - 고정 BFF 요청
 * @param inboundRequest - 실제 수신 요청
 * @returns BFF 응답
 * @throws 없음
 */
const forwardBff = async (request: Request, inboundRequest: Request): Promise<Response> => {
  const { method, signal } = request;
  if (request !== inboundRequest && method !== 'GET') return bffError(405);
  const bffTarget = resolveBffTarget(request.url, method);
  if (bffTarget.status === 405) {
    const allowHeaders = new Headers();
    if (bffTarget.allow) allowHeaders.set('allow', bffTarget.allow);
    return bffError(405, allowHeaders);
  }
  if (bffTarget.status !== 200) return bffError(bffTarget.status);
  const clientIp = resolveClientIp(
    getRequestIP(),
    inboundRequest.headers,
    process.env.MYWEB_TRUST_LOOPBACK_PROXY === '1',
  );
  const responseHeaders = new Headers({ 'cache-control': 'private, no-store' });
  const hopContextObj: BffHop = { clientIp, signal };
  const sid = readSid(inboundRequest.headers);
  const sessionAction = bffTarget.action;
  if (sessionAction) {
    if (sessionAction === 'session') {
      const authorizeResult = await authorizeSession(sid, hopContextObj, responseHeaders);
      if (authorizeResult.status === 200 || authorizeResult.status === 401) {
        return Response.json({ authenticated: authorizeResult.status === 200 }, { headers: responseHeaders });
      }
      copyRetryAfter(authorizeResult.retryAfter, responseHeaders);
      return bffError(authorizeResult.status, responseHeaders);
    }
    const sessionResult =
      sessionAction === 'login'
        ? await loginSession(request, hopContextObj, responseHeaders)
        : await revokeSession(sessionAction, sid, hopContextObj, responseHeaders);
    if (sessionResult.status === 204) return new Response(null, { status: 204, headers: responseHeaders });
    copyRetryAfter(sessionResult.retryAfter, responseHeaders);
    return bffError(sessionResult.status, responseHeaders, sessionResult.error);
  }

  const backendUrl = bffTarget.backendUrl;
  const pathWithQuery = bffTarget.pathWithQuery;
  if (!backendUrl || pathWithQuery === undefined) return bffError(404);
  const requestBody = bffTarget.bodyless ? null : request.body;
  const contentType = request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase();
  if (bffTarget.bodyless) {
    const contentLength = request.headers.get('content-length');
    if (request.headers.has('transfer-encoding') || (contentLength !== null && contentLength !== '0')) {
      return bffError(415, responseHeaders);
    }
    // Nitro는 빈 POST에도 스트림을 제공하므로 실제 바이트가 있는 경우만 거부한다.
    if (request.body) {
      const reader = request.body.getReader();
      while (true) {
        const chunk = await reader.read();
        if (chunk.done) break;
        if (chunk.value.byteLength) {
          await reader.cancel();
          return bffError(415, responseHeaders);
        }
      }
    }
  } else if (method === 'POST' && contentType !== 'application/json') {
    return bffError(415, responseHeaders);
  }
  const sessionResult =
    bffTarget.isProtected === true ? await authorizeSession(sid, hopContextObj, responseHeaders) : undefined;
  if (sessionResult && sessionResult.status !== 200) {
    copyRetryAfter(sessionResult.retryAfter, responseHeaders);
    return bffError(sessionResult.status, responseHeaders);
  }
  let signedHeaders: Headers;
  try {
    if (!clientIp) throw new Error('Missing peer address');
    signedHeaders = createHopHeaders('public-api', method, pathWithQuery, clientIp);
  } catch {
    logBffFailure('hop-unavailable');
    return bffError(503, responseHeaders);
  }
  const isPasswordChange = pathWithQuery === PASSWORD_CHANGE_PATH && method === 'POST';
  if (isPasswordChange) signedHeaders.set('origin', PUBLIC_ORIGIN);
  signedHeaders.set('accept', 'application/json');
  if (requestBody) signedHeaders.set('content-type', 'application/json');
  if (sessionResult?.bearer) signedHeaders.set('authorization', `Bearer ${sessionResult.bearer}`);
  const ownsIdempotencyKey =
    method === 'POST' && (pathWithQuery === TASK_WRITE_PATH || pathWithQuery === SIGNUP_WRITE_PATH);
  if (ownsIdempotencyKey) {
    const idempotencyKey = request.headers.get('idempotency-key');
    if (idempotencyKey) signedHeaders.set('idempotency-key', idempotencyKey);
  }
  const requestId = signedHeaders.get('x-request-id');
  if (requestId) responseHeaders.set('x-request-id', requestId);
  let upstream: Response;
  try {
    upstream =
      method === 'POST'
        ? await fetch(backendUrl, {
            method: 'POST',
            headers: signedHeaders,
            redirect: 'manual',
            signal,
            body: requestBody,
            duplex: 'half',
          } as RequestInit)
        : await fetch(backendUrl, {
            method: 'GET',
            headers: signedHeaders,
            redirect: 'manual',
            signal,
            body: requestBody,
            duplex: 'half',
          } as RequestInit);
  } catch {
    logBffFailure('upstream-unavailable');
    return bffError(502, responseHeaders);
  }
  const bffResponse = await toBffResponse(upstream, responseHeaders);
  if (isPasswordChange && bffResponse.status === 200) expireSid(bffResponse.headers);
  return bffResponse;
};

export { bffError, forwardBff };
