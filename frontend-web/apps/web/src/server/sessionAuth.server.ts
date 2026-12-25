/**
 * 파일명: src/server/sessionAuth.server.ts
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 비공개 세션 저장소와 유일한 Web 인증 쿠키 경계
 */

import '@tanstack/react-start/server-only';

import { readObject } from '../lib/api/readObject.ts';
import { zod } from '../lib/schema.ts';
import { readSafeError, type SafeError } from './bffError.server.ts';
import { createHopHeaders } from './hopSignature.server.ts';
import { logBffFailure } from './logger.server.ts';
import { BFF_SESSION_STORE_ORIGIN } from './originPolicy.server.ts';

const SID_NAME = '__Host-sid';
const SID_ATTRIBUTES = 'Path=/; Secure; HttpOnly; SameSite=Lax';
const sidPattern = /^[A-Za-z0-9_-]{43}$/;

/** 세션 동작 결과 */
interface SessionResult {
  /** 반환 HTTP 상태 */
  status: number;
  /** 저장소가 보낸 재시도 헤더 */
  retryAfter?: string | null;
  /** 승인된 저장소 오류 */
  error?: SafeError;
}

/** 인가 결과 */
interface AuthorizeResult extends SessionResult {
  /** 업스트림 호출용 단기 Bearer */
  bearer?: string;
}

/** 비공개 저장소 Hop 문맥 */
interface SessionHop {
  /** 정규화된 클라이언트 IP */
  clientIp: string | undefined;
  /** 수신 취소 신호 */
  signal: AbortSignal;
}

/** 세션 동작 값 */
interface PrivateActionValue {
  /** 승인된 비공개 동작 */
  action: 'login' | 'authorize' | 'logout' | 'revoke-all';
}

/** 비공개 저장소 응답 */
interface PrivateResponse {
  /** 저장소 응답 */
  response: Response;
  /** 전송한 요청 식별자 */
  requestId: string | null;
}

const loginCredentials = zod.object({
  username: zod.string(),
  password: zod.string(),
  rememberMe: zod.boolean().optional(),
});

/**
 * @description 유일한 opaque 세션 쿠키 추출 및 중복·형식 오류 거부
 * @param headers - 수신 요청 헤더
 * @returns 세션 식별자 또는 거부 표시
 * @throws 없음
 */
const readSid = (headers: Headers): string | undefined => {
  let sid: string | undefined;
  for (const pair of (headers.get('cookie') ?? '').split(';')) {
    const [cookieName, cookieValue] = pair.trim().split('=');
    if (cookieName !== SID_NAME) continue;
    if (sid || !cookieValue || !sidPattern.test(cookieValue) || pair.trim() !== `${SID_NAME}=${cookieValue}`) {
      return undefined;
    }
    sid = cookieValue;
  }
  return sid;
};

/**
 * @description 발급과 동일한 보안 속성으로 세션 쿠키 만료
 * @param headers - 재사용할 응답 헤더
 * @returns 없음
 * @throws 없음
 */
const expireSid = (headers: Headers): void => {
  headers.append('set-cookie', `${SID_NAME}=; ${SID_ATTRIBUTES}; Max-Age=0`);
};

/**
 * @description Browser 헤더 없이 고정 loopback과 전용 audience로 전송
 * @param privateAction - 승인된 비공개 동작
 * @param body - JSON 본문 문자열
 * @param hop - 정규화된 클라이언트 IP와 취소 신호
 * @returns 저장소 응답과 요청 식별자
 * @throws 없음
 */
const sessionRequest = async (
  privateAction: PrivateActionValue['action'],
  body: string,
  hop: SessionHop,
): Promise<PrivateResponse> => {
  const path = `/internal/bff-session/${privateAction}`;
  const endpoint = new URL(path, BFF_SESSION_STORE_ORIGIN);
  if (endpoint.origin !== BFF_SESSION_STORE_ORIGIN) {
    return { response: new Response(null, { status: 503 }), requestId: null };
  }
  let requestId: string | null = null;
  try {
    if (!hop.clientIp) throw new Error('Missing request peer');
    const hopHeaders = createHopHeaders('bff-session', 'POST', path, hop.clientIp);
    requestId = hopHeaders.get('x-request-id');
    hopHeaders.set('content-type', 'application/json');
    hopHeaders.set('accept', 'application/json');
    const requestInitObj: RequestInit = {
      method: 'POST',
      headers: hopHeaders,
      body,
      redirect: 'manual',
      signal: AbortSignal.any([hop.signal, AbortSignal.timeout(5_000)]),
    };
    return { response: await fetch(endpoint, requestInitObj), requestId };
  } catch {
    logBffFailure('upstream-unavailable');
    return { response: new Response(null, { status: 503 }), requestId };
  }
};

/**
 * @description 허용된 장애·인증 상태와 지연 시간만 반환
 * @param privateResponse - 저장소 응답과 요청 식별자
 * @returns 정규화된 세션 실패 결과
 * @throws 없음
 */
const sessionFailure = async (privateResponse: PrivateResponse): Promise<SessionResult> => {
  const { response: failureResponse, requestId } = privateResponse;
  const { status } = failureResponse;
  if (status === 401 || status === 422 || status === 429) {
    // 본문이 늦어도 저장소가 이미 보낸 상태는 그대로 전달한다.
    const error = await readSafeError(failureResponse, requestId).catch(() => undefined);
    return { status, retryAfter: status === 429 ? failureResponse.headers.get('retry-after') : undefined, error };
  }
  await failureResponse.body?.cancel().catch(() => undefined);
  return { status: status >= 300 && status < 400 ? 502 : 503 };
};

/**
 * @description 로그인 결과에서 인증 쿠키만 발급하고 원본 JSON 폐기
 * @param request - 수신 로그인 요청
 * @param hop - 정규화된 클라이언트 IP와 취소 신호
 * @param headers - 재사용할 응답 헤더
 * @returns 로그인 세션 결과
 * @throws 없음
 */
const loginSession = async (request: Request, hop: SessionHop, headers: Headers): Promise<SessionResult> => {
  const contentType = request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase();
  if (contentType !== 'application/json' || !request.body) return { status: 415 };
  let loginBody: zod.infer<typeof loginCredentials>;
  try {
    loginBody = loginCredentials.parse(await request.json());
  } catch {
    return { status: 422 };
  }
  const storage = await sessionRequest('login', JSON.stringify(loginBody), hop);
  if (storage.requestId) headers.set('x-request-id', storage.requestId);
  if (storage.response.status !== 200) return sessionFailure(storage);
  try {
    const storageBody: unknown = await storage.response.json();
    const loginPayload = readObject(readObject(storageBody).result);
    if (
      typeof loginPayload.sid !== 'string' ||
      !sidPattern.test(loginPayload.sid) ||
      typeof loginPayload.expiresIn !== 'number' ||
      !Number.isSafeInteger(loginPayload.expiresIn) ||
      loginPayload.expiresIn <= 0
    )
      throw new Error('Invalid session');
    const maxAge = loginBody.rememberMe ? `; Max-Age=${loginPayload.expiresIn}` : '';
    headers.append('set-cookie', `${SID_NAME}=${loginPayload.sid}; ${SID_ATTRIBUTES}${maxAge}`);
    return { status: 204 };
  } catch {
    logBffFailure('invalid-upstream-response');
    return { status: 503 };
  }
};

/**
 * @description 요청 단위로 저장소를 확인하고 단기 Bearer를 메모리에만 보유
 * @param sid - 세션 식별자
 * @param hop - 정규화된 클라이언트 IP와 취소 신호
 * @param headers - 재사용할 응답 헤더
 * @returns 인가 결과와 단기 Bearer
 * @throws 없음
 */
const authorizeSession = async (
  sid: string | undefined,
  hop: SessionHop,
  headers: Headers,
): Promise<AuthorizeResult> => {
  if (!sid) return { status: 401 };
  const storage = await sessionRequest('authorize', JSON.stringify({ sid }), hop);
  if (storage.response.status !== 200) {
    if (storage.response.status === 401) expireSid(headers);
    return sessionFailure(storage);
  }
  try {
    const storageBody: unknown = await storage.response.json();
    const authorizePayload = readObject(readObject(storageBody).result);
    if (
      typeof authorizePayload.accessToken !== 'string' ||
      !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(authorizePayload.accessToken)
    )
      throw new Error('Invalid authorization');
    return { status: 200, bearer: authorizePayload.accessToken };
  } catch {
    logBffFailure('invalid-upstream-response');
    return { status: 503 };
  }
};

/**
 * @description 저장소가 세션 폐기를 확정하거나 401을 반환할 때만 쿠키 만료
 * @param privateAction - 로그아웃 또는 전체 폐기 동작
 * @param sid - 세션 식별자
 * @param hop - 정규화된 클라이언트 IP와 취소 신호
 * @param headers - 재사용할 응답 헤더
 * @returns 세션 폐기 결과
 * @throws 없음
 */
const revokeSession = async (
  privateAction: 'logout' | 'revoke-all',
  sid: string | undefined,
  hop: SessionHop,
  headers: Headers,
): Promise<SessionResult> => {
  if (!sid) return { status: privateAction === 'logout' ? 204 : 401 };
  const storage = await sessionRequest(privateAction, JSON.stringify({ sid }), hop);
  if (storage.requestId) headers.set('x-request-id', storage.requestId);
  const { status } = storage.response;
  if (status === 204 || status === 401) expireSid(headers);
  if (status === 204 || (privateAction === 'logout' && status === 401)) return { status: 204 };
  return sessionFailure(storage);
};

export type { AuthorizeResult, PrivateActionValue, SessionHop, SessionResult };
export { authorizeSession, expireSid, loginSession, readSid, revokeSession };
