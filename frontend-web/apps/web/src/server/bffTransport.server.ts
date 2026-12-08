/**
 * 파일명: src/server/bffTransport.server.ts
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 고정 업스트림, 요청별 세션 및 허용 헤더를 통한 BFF 전송
 */

import '@tanstack/react-start/server-only';

import { getRequestIP } from '@tanstack/react-start/server';
import { createHopHeaders, resolveClientIp } from './hopSignature.server';
import { logBffFailure } from './logger.server';
import { PASSWORD_CHANGE_PATH, PUBLIC_ORIGIN, resolveBffTarget } from './originPolicy.server';
import {
  authorizeSession,
  expireSid,
  loginSession,
  readSid,
  revokeSession,
} from './sessionAuth.server';

/** @description 원본 업스트림 내용과 무관한 안전한 HTTP 오류 응답 */
function bffError(status: number, headers = new Headers()): Response {
  headers.set('cache-control', 'private, no-store');
  const code = status === 401 ? 'BFF_AUTH_REQUIRED' : `BFF_${status}`;
  return Response.json(
    {
      status: false,
      message:
        status === 503 ? '서비스에 일시적으로 연결할 수 없습니다.' : '요청을 처리하지 못했습니다.',
      code,
      requestId: headers.get('x-request-id'),
    },
    { status, headers },
  );
}

/** @description 업스트림 제한 응답의 정수 지연 시간만 허용 */
function copyRetryAfter(value: string | null | undefined, headers: Headers): void {
  if (value && /^\d+$/.test(value)) headers.set('retry-after', value);
}

/** @description 공개 API 응답의 상태와 JSON 본문만 전달 */
async function toBffResponse(upstream: Response, headers: Headers): Promise<Response> {
  if (!upstream.ok) {
    await upstream.body?.cancel();
    if (upstream.status === 429) copyRetryAfter(upstream.headers.get('retry-after'), headers);
    return bffError(upstream.status < 400 ? 502 : upstream.status, headers);
  }
  if (upstream.status === 204) return new Response(null, { status: 204, headers });
  const contentType = upstream.headers.get('content-type');
  if (!contentType?.startsWith('application/json')) {
    await upstream.body?.cancel();
    logBffFailure('invalid-upstream-response');
    return bffError(502, headers);
  }
  headers.set('content-type', contentType);
  return new Response(upstream.body, { status: upstream.status, headers });
}

/** @description 원본 경로, 명시적인 세션 동작 및 요청별 Bearer를 통한 호출 */
async function forwardBff(request: Request, inboundRequest: Request): Promise<Response> {
  const { method, signal } = request;
  if (request !== inboundRequest && method !== 'GET') return bffError(405);
  const target = resolveBffTarget(request.url, method);
  if (target.status === 405) return bffError(405, new Headers({ allow: target.allow }));
  if (target.status !== 200) return bffError(target.status);

  const clientIp = resolveClientIp(
    getRequestIP(),
    inboundRequest.headers,
    process.env.MYWEB_TRUST_LOOPBACK_PROXY === '1',
  );
  const headers = new Headers({ 'cache-control': 'private, no-store' });
  const hop = { clientIp, signal };
  const sid = readSid(inboundRequest.headers);
  if ('action' in target) {
    const { action } = target;
    if (action === 'session') {
      const session = await authorizeSession(sid, hop, headers);
      if (session.status === 200 || session.status === 401) {
        return Response.json({ authenticated: session.status === 200 }, { headers });
      }
      copyRetryAfter(session.retryAfter, headers);
      return bffError(session.status, headers);
    }
    const result =
      action === 'login'
        ? await loginSession(request, hop, headers)
        : await revokeSession(action, sid, hop, headers);
    if (result.status === 204) return new Response(null, { status: 204, headers });
    copyRetryAfter(result.retryAfter, headers);
    return bffError(result.status, headers);
  }

  const session = target.isProtected ? await authorizeSession(sid, hop, headers) : undefined;
  if (session && session.status !== 200) {
    copyRetryAfter(session.retryAfter, headers);
    return bffError(session.status, headers);
  }
  // Nitro supplies a request stream for DELETE even when it has no HTTP body.
  const contentLength = request.headers.get('content-length');
  if (
    method === 'DELETE' &&
    (request.headers.has('transfer-encoding') || (contentLength !== null && contentLength !== '0'))
  )
    return bffError(415, headers);
  const requestBody = method === 'DELETE' ? null : request.body;
  const contentType = request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase();
  if (requestBody && contentType !== 'application/json') return bffError(415, headers);
  let signedHeaders: Headers;
  try {
    if (!clientIp) throw new Error('Missing peer address');
    signedHeaders = createHopHeaders('public-api', method, target.pathWithQuery, clientIp);
  } catch {
    logBffFailure('hop-unavailable');
    return bffError(503, headers);
  }
  const isPasswordChange = target.pathWithQuery === PASSWORD_CHANGE_PATH && method === 'POST';
  if (isPasswordChange) signedHeaders.set('origin', PUBLIC_ORIGIN);
  signedHeaders.set('accept', 'application/json');
  if (requestBody) signedHeaders.set('content-type', 'application/json');
  if (session?.bearer) signedHeaders.set('authorization', `Bearer ${session.bearer}`);
  const idempotencyKey = request.headers.get('idempotency-key');
  if (idempotencyKey && method !== 'GET') signedHeaders.set('idempotency-key', idempotencyKey);
  const requestId = signedHeaders.get('x-request-id');
  if (requestId) headers.set('x-request-id', requestId);
  const init: RequestInit & { duplex: 'half' } = {
    method,
    headers: signedHeaders,
    redirect: 'manual',
    signal,
    body: requestBody,
    duplex: 'half',
  };

  let upstream: Response;
  try {
    upstream = await fetch(target.backendUrl, init);
  } catch {
    logBffFailure('upstream-unavailable');
    return bffError(502, headers);
  }
  const bffResponse = await toBffResponse(upstream, headers);
  if (isPasswordChange && bffResponse.status === 200) expireSid(bffResponse.headers);
  return bffResponse;
}

export { bffError, forwardBff };
