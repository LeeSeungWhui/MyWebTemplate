/**
 * 파일명: src/lib/failure.ts
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 화면에 보일 오류의 종류와 공용 표시 문구
 */

/** 오류에 덧붙이는 서버 정보 */
interface FailureDetail {
  /** HTTP 상태. 응답이 없으면 생략 */
  status?: number;
  /** 안전 봉투를 통과한 서버 오류 코드 */
  code?: string;
  /** 안전 봉투를 통과한 요청 ID */
  requestId?: string;
  /** 다시 요청할 수 있는 시각(epoch ms) */
  retryAt?: number;
}

/** 안내 문구를 만드는 데 필요한 오류 정보 */
interface FailureText {
  /** 사용자에게 보일 문구 */
  message: string;
  /** 서버 오류 코드 */
  code?: string;
  /** 요청 ID */
  requestId?: string;
}

/** 문구를 그대로 화면에 보여도 되는 오류. 코드와 요청 ID는 승인한 서버 오류에만 있다. */
class Failure extends Error {
  readonly status: number;
  readonly code?: string;
  readonly requestId?: string;
  readonly retryAt: number;
  constructor(message: string, { status = 0, code, requestId, retryAt = 0 }: FailureDetail = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.requestId = requestId;
    this.retryAt = retryAt;
  }
}

/** 응답을 끝까지 받지 못한 오류. 서버는 이미 처리했을 수 있다. */
class LostResponse extends Failure {}

const badResponse = '서버 응답을 확인하지 못했습니다. 다시 시도해 주세요.';
const interrupted = '요청이 취소되었습니다.';

/**
 * @description 알 수 없는 예외의 원문을 감춘 화면용 오류
 * @param error - 잡은 예외
 * @returns 원래 Failure 또는 일반 안내로 바꾼 Failure
 * @throws 없음
 */
const toFailure = (error: unknown) =>
  error instanceof Failure ? error : new Failure('처리하지 못했습니다. 잠시 후 다시 시도해 주세요.');

/**
 * @description 문구, 남은 대기 시간, 코드와 요청 ID를 한 줄씩 나눈 공용 오류 안내
 * @param failure - 보여 줄 오류 정보
 * @param seconds - 다시 요청할 때까지 남은 초
 * @returns 줄바꿈으로 나눈 안내 문구
 * @throws 없음
 */
const explanation = ({ message, code, requestId }: FailureText, seconds = 0) =>
  [
    message,
    seconds > 0 && `${seconds}초 후 다시 시도하세요.`,
    code && requestId && `오류 코드 ${code} · 요청 ID ${requestId}`,
  ]
    .filter(Boolean)
    .join('\n');

export { badResponse, explanation, Failure, interrupted, LostResponse, toFailure };
