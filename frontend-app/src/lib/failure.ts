export interface FailureDetail {
  status?: number;
  code?: string;
  requestId?: string;
  retryAt?: number;
}
// Only an accepted server error carries a code and a request ID.
export class Failure extends Error {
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
// The response did not arrive in full, so the server may already have done the work.
export class LostResponse extends Failure {}
export const badResponse = '서버 응답을 확인하지 못했습니다. 다시 시도해 주세요.';
export const interrupted = '요청이 취소되었습니다.';
// Anything else is a bug or a device error; its own text is never shown.
export function toFailure(error: unknown) {
  return error instanceof Failure ? error : new Failure('처리하지 못했습니다. 잠시 후 다시 시도해 주세요.');
}
// Every screen shows an error as: text, remaining wait, code and request ID, one per line.
export function explanation(
  { message, code, requestId }: Pick<Failure, 'message' | 'code' | 'requestId'>,
  seconds = 0,
) {
  return [
    message,
    seconds > 0 && `${seconds}초 후 다시 시도하세요.`,
    code && requestId && `오류 코드 ${code} · 요청 ID ${requestId}`,
  ]
    .filter(Boolean)
    .join('\n');
}
