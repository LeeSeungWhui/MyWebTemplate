/**
 * 파일명: src/lib/api/extractApiError.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 서버 오류 봉투와 봉투가 없는 통신 실패를 공통 표시 계약으로 투영
 */

import { CancelledError } from '@tanstack/react-query';

const TRANSPORT_MESSAGE = '서비스에 일시적으로 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.';
const REQUEST_FAILURE_MESSAGE = '요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.';
const CANCELED_CODE = 'API_CANCELED';
const TRANSPORT_CODE = 'API_TRANSPORT';

/** 오류 봉투의 선택 필드 */
interface ApiErrorEnvelope {
  /** BFF 전송 경계가 부착한 HTTP 상태 */
  httpStatus?: unknown;
  /** 백엔드 오류 코드 */
  code?: unknown;
  /** 사용자 표시 오류 문구 */
  message?: unknown;
  /** 요청 추적 식별자 */
  requestId?: unknown;
  /** 재시도 지연 초 */
  retryAfter?: unknown;
}

/** 오류 이름만 가진 전송 예외 */
interface NamedError {
  /** 런타임 오류 이름 */
  name?: unknown;
}

/** 공통 API 오류 표시 계약 */
interface ApiErrorInfo {
  /** 표시 또는 분기용 오류 코드 */
  code: string;
  /** 사용자 표시 문구 */
  message: string;
  /** HTTP 상태 */
  httpStatus: number | undefined;
  /** 429 재시도 지연 초 */
  retryAfter: number | undefined;
  /** 요청 추적 식별자 */
  requestId: string | undefined;
  /** 취소된 요청 여부 */
  isCanceled: boolean;
}

/**
 * @description 취소 예외의 이름 판정
 * @param error - 원인 불명 예외
 * @returns 취소 예외 여부
 * @throws 없음
 */
const isCanceledError = (error: unknown): boolean => {
  if (error instanceof CancelledError) return true;
  if (typeof error !== 'object' || error === null) return false;
  const namedError = error as NamedError;
  return (
    namedError.name === 'AbortError' || namedError.name === 'CanceledError' || namedError.name === 'CancelledError'
  );
};

/**
 * @description 서버 문구가 없는 통신 실패용 한국어 표시 계약 생성
 * @param httpStatus - 확인된 HTTP 상태
 * @param requestId - 확인된 요청 식별자
 * @returns 통신 실패 오류 계약
 * @throws 없음
 */
const buildTransportError = (httpStatus: number | undefined, requestId: string | undefined): ApiErrorInfo => ({
  code: httpStatus ? `BFF_${httpStatus}` : TRANSPORT_CODE,
  message: httpStatus && httpStatus < 500 ? REQUEST_FAILURE_MESSAGE : TRANSPORT_MESSAGE,
  httpStatus,
  retryAfter: undefined,
  requestId,
  isCanceled: false,
});

/**
 * @description 서버 봉투의 코드·문구를 그대로 옮기고 봉투가 없는 실패에만 프론트 문구를 사용
 * @param error - BFF 전송 경계 또는 네트워크가 던진 원인 불명 예외. 이미 투영한 값은 같은 결과를 돌려줌
 * @returns 직렬화할 수 있는 공통 API 오류 표시 계약
 * @throws 없음
 */
const extractApiError = (error: unknown): ApiErrorInfo => {
  if (isCanceledError(error)) {
    return {
      code: CANCELED_CODE,
      message: '요청이 취소되었습니다.',
      httpStatus: undefined,
      retryAfter: undefined,
      requestId: undefined,
      isCanceled: true,
    };
  }
  if (error instanceof Error || typeof error !== 'object' || error === null)
    return buildTransportError(undefined, undefined);

  const envelope = error as ApiErrorEnvelope;
  const httpStatus = typeof envelope.httpStatus === 'number' ? envelope.httpStatus : undefined;
  const requestId = typeof envelope.requestId === 'string' && envelope.requestId ? envelope.requestId : undefined;
  const retryAfter =
    typeof envelope.retryAfter === 'number' && Number.isFinite(envelope.retryAfter) && envelope.retryAfter >= 0
      ? envelope.retryAfter
      : undefined;
  const code = typeof envelope.code === 'string' ? envelope.code.trim() : '';
  const message = typeof envelope.message === 'string' ? envelope.message.trim() : '';
  if (!code || !message) return buildTransportError(httpStatus, requestId);

  return {
    code,
    message,
    httpStatus,
    retryAfter,
    requestId,
    isCanceled: code === CANCELED_CODE,
  };
};

export type { ApiErrorInfo };
export { extractApiError };
