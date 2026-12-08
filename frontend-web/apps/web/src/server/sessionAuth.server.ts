/**
 * 파일명: src/server/sessionAuth.server.ts
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 비공개 세션 저장소와 유일한 Web 인증 쿠키 경계
 */

import '@tanstack/react-start/server-only';

import { z } from '../lib/schema';
import { createHopHeaders } from './hopSignature.server';
import { logBffFailure } from './logger.server';
import { BFF_SESSION_STORE_ORIGIN } from './originPolicy.server';

const SID_NAME = '__Host-sid';
const SID_ATTRIBUTES = 'Path=/; Secure; HttpOnly; SameSite=Lax';
const sidPattern = /^[A-Za-z0-9_-]{43}$/;
const loginCredentials = z.object({
  username: z.string(),
  password: z.string(),
  rememberMe: z.boolean().optional(),
});
const loginResult = z.object({
  result: z.object({ sid: z.string().regex(sidPattern), expiresIn: z.int().positive() }),
});
const authorizeResult = z.object({
  result: z.object({ accessToken: z.string().regex(/^[\w-]+\.[\w-]+\.[\w-]+$/) }),
});

type SessionResult = { status: number; retryAfter?: string };
type AuthorizeResult = SessionResult & { bearer?: string };
type SessionHop = { clientIp: string | undefined; signal: AbortSignal };
type PrivateAction = 'login' | 'authorize' | 'logout' | 'revoke-all';

/** @description 유일한 opaque 세션 쿠키 추출 및 중복·형식 오류 거부 */
function readSid(headers: Headers): string | undefined {
  let sid: string | undefined;
  for (const pair of (headers.get('cookie') ?? '').split(';')) {
    const [name, value] = pair.trim().split('=');
    if (name !== SID_NAME) continue;
    if (sid || !value || !sidPattern.test(value) || pair.trim() !== `${SID_NAME}=${value}`)
      return undefined;
    sid = value;
  }
  return sid;
}

/** @description 발급과 동일한 보안 속성으로 세션 쿠키 만료 */
function expireSid(headers: Headers): void {
  headers.append('set-cookie', `${SID_NAME}=; ${SID_ATTRIBUTES}; Max-Age=0`);
}

/** @description Browser 헤더 없이 고정 loopback과 전용 audience로 전송 */
async function sessionRequest(
  action: PrivateAction,
  body: string,
  hop: SessionHop,
): Promise<Response> {
  const path = `/internal/bff-session/${action}`;
  const endpoint = new URL(path, BFF_SESSION_STORE_ORIGIN);
  if (endpoint.origin !== BFF_SESSION_STORE_ORIGIN) return new Response(null, { status: 503 });
  try {
    if (!hop.clientIp) throw new Error('Missing request peer');
    const headers = createHopHeaders('bff-session', 'POST', path, hop.clientIp);
    headers.set('content-type', 'application/json');
    headers.set('accept', 'application/json');
    const init: RequestInit = {
      method: 'POST',
      headers,
      body,
      redirect: 'manual',
      signal: AbortSignal.any([hop.signal, AbortSignal.timeout(5_000)]),
    };
    return await fetch(endpoint, init);
  } catch {
    logBffFailure('upstream-unavailable');
    return new Response(null, { status: 503 });
  }
}

/** @description 허용된 장애·인증 상태와 지연 시간만 반환 */
async function sessionFailure(response: Response): Promise<SessionResult> {
  await response.body?.cancel();
  const { status } = response;
  if (status === 429) {
    const retryAfter = response.headers.get('retry-after') ?? '';
    return { status, retryAfter: /^\d+$/.test(retryAfter) ? retryAfter : undefined };
  }
  if (status === 401 || status === 422) return { status };
  return { status: 503 };
}

/** @description 로그인 결과에서 인증 쿠키만 발급하고 원본 JSON 폐기 */
async function loginSession(
  request: Request,
  hop: SessionHop,
  headers: Headers,
): Promise<SessionResult> {
  const contentType = request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase();
  if (contentType !== 'application/json' || !request.body) return { status: 415 };
  let loginBody: z.infer<typeof loginCredentials>;
  try {
    loginBody = loginCredentials.parse(await request.json());
  } catch {
    return { status: 422 };
  }
  const storageResponse = await sessionRequest('login', JSON.stringify(loginBody), hop);
  if (!storageResponse.ok) return sessionFailure(storageResponse);
  try {
    const { result } = loginResult.parse(await storageResponse.json());
    const maxAge = loginBody.rememberMe ? `; Max-Age=${result.expiresIn}` : '';
    headers.append('set-cookie', `${SID_NAME}=${result.sid}; ${SID_ATTRIBUTES}${maxAge}`);
    return { status: 204 };
  } catch {
    logBffFailure('invalid-upstream-response');
    return { status: 503 };
  }
}

/** @description 요청 단위로 저장소를 확인하고 단기 Bearer를 메모리에만 보유 */
async function authorizeSession(
  sid: string | undefined,
  hop: SessionHop,
  headers: Headers,
): Promise<AuthorizeResult> {
  if (!sid) return { status: 401 };
  const storageResponse = await sessionRequest('authorize', JSON.stringify({ sid }), hop);
  if (!storageResponse.ok) {
    if (storageResponse.status === 401) expireSid(headers);
    return sessionFailure(storageResponse);
  }
  try {
    const { result } = authorizeResult.parse(await storageResponse.json());
    return { status: 200, bearer: result.accessToken };
  } catch {
    logBffFailure('invalid-upstream-response');
    return { status: 503 };
  }
}

/** @description 저장소가 세션 폐기를 확정하거나 401을 반환할 때만 쿠키 만료 */
async function revokeSession(
  action: 'logout' | 'revoke-all',
  sid: string | undefined,
  hop: SessionHop,
  headers: Headers,
): Promise<SessionResult> {
  if (!sid) return { status: action === 'logout' ? 204 : 401 };
  const storageResponse = await sessionRequest(action, JSON.stringify({ sid }), hop);
  const { status } = storageResponse;
  if (status === 204 || status === 401) expireSid(headers);
  if (status === 204 || (action === 'logout' && status === 401)) return { status: 204 };
  return sessionFailure(storageResponse);
}

export { authorizeSession, expireSid, loginSession, readSid, revokeSession };
