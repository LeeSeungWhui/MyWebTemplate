/**
 * 파일명: src/server/bffError.server.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 두 업스트림의 오류를 안전한 BFF 오류로 바꾸는 유일한 판정
 */

import '@tanstack/react-start/server-only';

const SAFE_ERROR_CODE = /^[A-Z][A-Z0-9_]{2,63}$/;
const REQUEST_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const UNSAFE_MESSAGE = /traceback|exception/i;
const MAX_MESSAGE_LENGTH = 200;

/** 브라우저에 전달해도 되는 업스트림 오류 */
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

/**
 * @description 전송 제한 시간이 끝난 실패만 구분. 호출자의 취소는 해당하지 않음
 * @param error - 업스트림 호출 또는 본문 수신이 던진 예외
 * @returns 시간 초과 여부
 * @throws 없음
 */
const isTimeoutError = (error: unknown): boolean => error instanceof Error && error.name === 'TimeoutError';

/**
 * @description 제어문자·마크업·내부 진단 문자열이 없는 사용자 메시지만 승인
 * @param message - 업스트림이 반환한 사용자 문구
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
 * @description 상관된 요청 ID와 안전한 코드·사용자 메시지를 가진 오류 봉투만 승인
 * @param upstream - 실패한 업스트림 응답
 * @param requestId - 전송한 요청 식별자
 * @returns 승인된 오류 또는 거부 표시
 * @throws 본문 수신 중 시간 초과
 */
const readSafeError = async (upstream: Response, requestId: string | null): Promise<SafeError | undefined> => {
  const contentType = upstream.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase();
  if (contentType !== 'application/json' || !requestId || !REQUEST_ID.test(requestId)) {
    await upstream.body?.cancel().catch(() => undefined);
    return undefined;
  }
  let upstreamValue: unknown;
  try {
    upstreamValue = await upstream.json();
  } catch (error) {
    if (isTimeoutError(error)) throw error;
    return undefined;
  }
  if (!upstreamValue || typeof upstreamValue !== 'object' || Array.isArray(upstreamValue)) return undefined;
  const envelope = upstreamValue as UpstreamErrorEnvelope;
  if (envelope.status !== false) return undefined;
  if (typeof envelope.code !== 'string' || !SAFE_ERROR_CODE.test(envelope.code)) return undefined;
  if (typeof envelope.message !== 'string') return undefined;
  const message = envelope.message.trim();
  if (!isSafeMessage(message)) return undefined;
  if (envelope.requestId !== requestId) return undefined;
  return { code: envelope.code, message, requestId };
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
 * @description 원본 업스트림 내용과 무관한 안전한 HTTP 오류 응답
 * @param status - 반환 HTTP 상태
 * @param headers - 재사용할 안전한 응답 헤더
 * @param approvedError - 승인된 업스트림 오류
 * @returns 안전한 오류 응답
 * @throws 없음
 */
const bffError = (status: number, headers = new Headers(), approvedError?: SafeError): Response => {
  headers.set('cache-control', 'private, no-store');
  if (approvedError) headers.set('x-request-id', approvedError.requestId);
  const isUnavailable = status === 503 || status === 504;
  return Response.json(
    {
      status: false,
      code: approvedError?.code ?? (status === 401 ? 'BFF_AUTH_REQUIRED' : `BFF_${status}`),
      message:
        approvedError?.message ??
        (isUnavailable ? '서비스에 일시적으로 연결할 수 없습니다.' : '요청을 처리하지 못했습니다.'),
      requestId: headers.get('x-request-id'),
    },
    { status, headers },
  );
};

export type { SafeError };
export { bffError, copyRetryAfter, isTimeoutError, readSafeError };
