/**
 * 파일명: src/server/bffTransport.server.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 고정 업스트림, 요청별 세션 및 허용 헤더를 통한 BFF 전송
 */

import '@tanstack/react-start/server-only';

import { getRequestIP } from '@tanstack/react-start/server';
import { CHANGE_PASSWORD } from '../features/auth/authOperations.ts';
import { bffError, copyRetryAfter, isTimeoutError, readSafeError } from './bffError.server.ts';
import { createHopHeaders, resolveClientIp } from './hopSignature.server.ts';
import { logBffFailure } from './logger.server.ts';
import { PUBLIC_ORIGIN, resolveBffTarget } from './originPolicy.server.ts';
import { authorizeSession, expireSid, loginSession, readSid, revokeSession } from './sessionAuth.server.ts';

const PUBLIC_API_TIMEOUT_MS = 10_000;

/** BFF Hop 요청 문맥 */
interface BffHop {
  /** 정규화된 클라이언트 IP */
  clientIp: string | undefined;
  /** 수신 취소 신호 */
  signal: AbortSignal;
}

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
 * @description 공개 API 응답의 상태, 승인된 오류 봉투 또는 끝까지 받은 JSON 본문만 전달
 * @param upstream - 업스트림 응답
 * @param headers - 재사용할 응답 헤더
 * @returns BFF 응답
 * @throws 본문 수신 중 시간 초과·연결 중단
 */
const toBffResponse = async (upstream: Response, headers: Headers): Promise<Response> => {
  if (upstream.status < 200 || (upstream.status >= 300 && upstream.status < 400) || upstream.status >= 600) {
    await upstream.body?.cancel();
    return bffError(502, headers);
  }
  if (!upstream.ok) {
    const approvedError = await readSafeError(upstream, headers.get('x-request-id'));
    if (!approvedError) logBffFailure('unsafe-upstream-error');
    copySafeUpstreamHeaders(upstream, headers);
    return bffError(upstream.status, headers, approvedError);
  }
  if (upstream.status === 204) return new Response(null, { status: 204, headers });
  const contentType = upstream.headers.get('content-type');
  if (contentType?.split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
    await upstream.body?.cancel();
    logBffFailure('invalid-upstream-response');
    return bffError(502, headers);
  }
  const responseText = await upstream.text();
  try {
    JSON.parse(responseText);
  } catch {
    logBffFailure('invalid-upstream-response');
    return bffError(502, headers);
  }
  headers.set('content-type', contentType);
  return new Response(responseText, { status: upstream.status, headers });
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

  const { operation, backendUrl, pathWithQuery } = bffTarget;
  if (!operation || !backendUrl || pathWithQuery === undefined) return bffError(404);
  const requestBody = operation.bodyless ? null : request.body;
  const contentType = request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase();
  if (operation.bodyless) {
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
    operation.access === 'public' ? undefined : await authorizeSession(sid, hopContextObj, responseHeaders);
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
  const isPasswordChange = operation === CHANGE_PASSWORD;
  if (isPasswordChange) signedHeaders.set('origin', PUBLIC_ORIGIN);
  signedHeaders.set('accept', 'application/json');
  if (requestBody) signedHeaders.set('content-type', 'application/json');
  if (sessionResult?.bearer) signedHeaders.set('authorization', `Bearer ${sessionResult.bearer}`);
  if (operation.idempotent) {
    const idempotencyKey = request.headers.get('idempotency-key');
    if (idempotencyKey) signedHeaders.set('idempotency-key', idempotencyKey);
  }
  const requestId = signedHeaders.get('x-request-id');
  if (requestId) responseHeaders.set('x-request-id', requestId);
  // 제한 시간은 응답 헤더뿐 아니라 본문을 모두 받을 때까지 적용된다.
  const upstreamSignal = AbortSignal.any([signal, AbortSignal.timeout(PUBLIC_API_TIMEOUT_MS)]);
  try {
    const upstream =
      method === 'POST'
        ? await fetch(backendUrl, {
            method: 'POST',
            headers: signedHeaders,
            redirect: 'manual',
            signal: upstreamSignal,
            body: requestBody,
            duplex: 'half',
          } as RequestInit)
        : await fetch(backendUrl, {
            method: 'GET',
            headers: signedHeaders,
            redirect: 'manual',
            signal: upstreamSignal,
            body: requestBody,
            duplex: 'half',
          } as RequestInit);
    const bffResponse = await toBffResponse(upstream, responseHeaders);
    if (isPasswordChange && bffResponse.status === 200) expireSid(bffResponse.headers);
    return bffResponse;
  } catch (error) {
    const isTimeout = isTimeoutError(error);
    logBffFailure(isTimeout ? 'upstream-timeout' : 'upstream-unavailable');
    return bffError(isTimeout ? 504 : 502, responseHeaders);
  }
};

export { forwardBff };
