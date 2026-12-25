/**
 * 파일명: src/server/sessionAuth.server.ts
 * 작성자: LSH
 * 갱신일: 2026-12-13
 * 설명: 비공개 세션 저장소와 유일한 Web 인증 쿠키 경계
 */

import '@tanstack/react-start/server-only';

import { readObject } from '../lib/api/readObject.ts';
import { zod } from '../lib/schema.ts';
import { createHopHeaders } from './hopSignature.server.ts';
import { logBffFailure } from './logger.server.ts';
import { BFF_SESSION_STORE_ORIGIN } from './originPolicy.server.ts';

const SID_NAME = '__Host-sid';
const SID_ATTRIBUTES = 'Path=/; Secure; HttpOnly; SameSite=Lax';
const sidPattern = /^[A-Za-z0-9_-]{43}$/;
const SAFE_ERROR_CODE = /^[A-Z][A-Z0-9_]{2,63}$/;
const REQUEST_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const UNSAFE_MESSAGE = /traceback|exception/i;
const MAX_MESSAGE_LENGTH = 200;

/** 비공개 저장소 오류 봉투 */
interface PrivateError {
  /** 승인된 오류 코드 */
  code: string;
  /** 안전한 사용자 문구 */
  message: string;
  /** 상관된 요청 식별자 */
  requestId: string;
}

/** 세션 동작 결과 */
interface SessionResult {
  /** 반환 HTTP 상태 */
  status: number;
  /** 정수 재시도 지연 문자열 */
  retryAfter?: string;
  /** 승인된 오류 봉투 */
  error?: PrivateError;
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

/** 비공개 오류 봉투 판독 값 */
interface PrivateErrorEnvelope {
  /** 오류 봉투 상태 */
  status?: unknown;
  /** 오류 코드 */
  code?: unknown;
  /** 사용자 문구 */
  message?: unknown;
  /** 요청 식별자 */
  requestId?: unknown;
}

const loginCredentials = zod.object({
  username: zod.string(),
  password: zod.string(),
  rememberMe: zod.boolean().optional(),
});

/**
 * @description 제어문자·마크업·내부 진단 문자열이 없는 사용자 메시지만 승인
 * @param message - 저장소가 반환한 사용자 문구
 * @returns 안전한 문구 여부
 * @throws 없음
 */
const isSafeMessage = (message: string): boolean => {
  if (!message || UNSAFE_MESSAGE.test(message)) return false;
  let length = 0;
  for (const character of message) {
    const code = character.codePointAt(0) ?? 0;
    length += 1;
    if (length > MAX_MESSAGE_LENGTH || code < 0x20 || (code >= 0x7f && code <= 0x9f)) return false;
    if ((code >= 0xd800 && code <= 0xdfff) || character === '<' || character === '>') return false;
  }
  return true;
};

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
  try {
    if (!hop.clientIp) throw new Error('Missing request peer');
    const hopHeaders = createHopHeaders('bff-session', 'POST', path, hop.clientIp);
    hopHeaders.set('content-type', 'application/json');
    hopHeaders.set('accept', 'application/json');
    const requestInitObj: RequestInit = {
      method: 'POST',
      headers: hopHeaders,
      body,
      redirect: 'manual',
      signal: AbortSignal.any([hop.signal, AbortSignal.timeout(5_000)]),
    };
    return { response: await fetch(endpoint, requestInitObj), requestId: hopHeaders.get('x-request-id') };
  } catch {
    logBffFailure('upstream-unavailable');
    return { response: new Response(null, { status: 503 }), requestId: null };
  }
};

/**
 * @description 로그인 실패 봉투에서 상관된 요청 ID와 안전한 필드만 승인
 * @param privateResponse - 저장소 응답과 요청 식별자
 * @returns 승인된 오류 봉투 또는 거부 표시
 * @throws 없음
 */
const readPrivateError = async (privateResponse: PrivateResponse): Promise<PrivateError | undefined> => {
  const { response: errorResponse, requestId } = privateResponse;
  if (!requestId || !REQUEST_ID.test(requestId)) return undefined;
  if (errorResponse.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
    await errorResponse.body?.cancel();
    return undefined;
  }
  let privateValue: unknown;
  try {
    privateValue = await errorResponse.json();
  } catch {
    return undefined;
  }
  if (!privateValue || typeof privateValue !== 'object' || Array.isArray(privateValue)) return undefined;
  const envelope = privateValue as PrivateErrorEnvelope;
  if (envelope.status !== false) return undefined;
  if (typeof envelope.code !== 'string' || !SAFE_ERROR_CODE.test(envelope.code)) return undefined;
  if (typeof envelope.message !== 'string') return undefined;
  const message = envelope.message.trim();
  if (!isSafeMessage(message)) return undefined;
  if (envelope.requestId !== requestId) return undefined;
  return { code: envelope.code, message, requestId };
};

/**
 * @description 허용된 장애·인증 상태와 지연 시간만 반환
 * @param privateResponse - 저장소 응답과 요청 식별자
 * @returns 정규화된 세션 실패 결과
 * @throws 없음
 */
const sessionFailure = async (privateResponse: PrivateResponse): Promise<SessionResult> => {
  const { response: failureResponse } = privateResponse;
  const { status } = failureResponse;
  if (status === 429) {
    const retryAfter = failureResponse.headers.get('retry-after') ?? '';
    return {
      status,
      retryAfter: /^\d+$/.test(retryAfter) ? retryAfter : undefined,
      error: await readPrivateError(privateResponse),
    };
  }
  if (status === 401 || status === 422) {
    return { status, error: await readPrivateError(privateResponse) };
  }
  await failureResponse.body?.cancel();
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
  const { status } = storage.response;
  if (status === 204 || status === 401) expireSid(headers);
  if (status === 204 || (privateAction === 'logout' && status === 401)) return { status: 204 };
  return sessionFailure(storage);
};

export type { AuthorizeResult, PrivateActionValue, PrivateError, SessionHop, SessionResult };
export { authorizeSession, expireSid, isSafeMessage, loginSession, readSid, revokeSession };
