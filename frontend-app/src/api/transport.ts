export class Failure extends Error {
  readonly status: number;
  readonly retryAt: number;
  constructor(message: string, status = 0, retryAt = 0) {
    super(message);
    this.status = status;
    this.retryAt = retryAt;
  }
}
export const badResponse = '서버 응답을 확인하지 못했습니다. 다시 시도해 주세요.';
export const interrupted = '요청이 취소되었습니다.';
export function explanation(error: unknown) {
  return error instanceof Failure ? error.message : '처리하지 못했습니다. 잠시 후 다시 시도해 주세요.';
}

export function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function responseError(status: number, value: unknown, retry: string | null) {
  if (status === 429) {
    const now = Date.now();
    const until = retry && /^\d+$/.test(retry) ? now + Number(retry) * 1000 : Date.parse(retry ?? '');
    return new Failure(
      '요청이 많습니다. 잠시 기다려 주세요.',
      429,
      Number.isFinite(until) ? until : now + 60000,
    );
  }
  // Only public business errors. Never reflect server diagnostics, arbitrary JSON or credentials.
  if (status >= 400 && status < 500 && isObject(value)) {
    const { status: success, code, message } = value;
    if (
      success === false &&
      typeof code === 'string' &&
      /^(AUTH|TASK|PROFILE|PROF|IDEMPOTENCY)_[A-Z0-9_]+$/.test(code) &&
      typeof message === 'string' &&
      message.length <= 180 &&
      /[가-힣]/.test(message) &&
      /^[가-힣ㄱ-ㅎㅏ-ㅣa-zA-Z0-9 .,!?()·%~/-]+$/.test(message) &&
      !/[a-zA-Z0-9]{16}|token|password|bearer|secret/i.test(message)
    ) {
      return new Failure(message, status);
    }
  }
  if (status === 401) return new Failure('인증 정보를 확인해 주세요.', status);
  if (status === 404) return new Failure('해당 항목을 찾을 수 없습니다.', status);
  return new Failure(
    status >= 500
      ? '서비스가 일시적으로 불안정합니다. 잠시 후 다시 시도해 주세요.'
      : '요청을 처리하지 못했습니다. 입력 내용을 확인해 주세요.',
    status,
  );
}

type Options = {
  body?: object;
  token?: string;
  key?: string;
  signal?: AbortSignal;
  // Guest e-mail only. null leaves the wait with the form, never cache a reset link or token.
  account?: string | null;
};
export class Transport {
  private readonly origin: string;
  private readonly send: typeof fetch;
  private waits = new Map<string, number>();
  constructor(origin: string, send: typeof fetch = fetch) {
    this.origin = origin;
    this.send = send;
  }
  resetWaits() {
    // In-flight responses must not repopulate the next session's map.
    this.waits = new Map();
  }
  async request(
    method: 'GET' | 'POST',
    path: string,
    expectedStatus: 200 | 201 | 204,
    options: Options = {},
  ): Promise<unknown> {
    const { body, token, key, signal, account } = options;
    const { send, waits } = this;
    const scope = `${method} ${path.split('?')[0]} ${account?.trim().toLowerCase() ?? ''}`;
    const until = waits.get(scope);
    if (until && until > Date.now()) throw new Failure('잠시 기다린 뒤 다시 시도해 주세요.', 429, until);
    waits.delete(scope);
    if (signal?.aborted) throw new Failure(interrupted);
    const controller = new AbortController();
    const abort = () => controller.abort();
    signal?.addEventListener('abort', abort);
    const timer = setTimeout(abort, 15000);
    try {
      const response = await send(`${this.origin}/api/v1/${path}`, {
        method,
        signal: controller.signal,
        credentials: 'omit',
        redirect: 'error',
        cache: 'no-store',
        headers: {
          Accept: 'application/json',
          'Accept-Language': 'ko',
          ...(body && { 'Content-Type': 'application/json' }),
          ...(token && { Authorization: `Bearer ${token}` }),
          ...(key && { 'Idempotency-Key': key }),
        },
        ...(body && { body: JSON.stringify(body) }),
      });
      if (response.redirected) throw new Failure(badResponse);
      const payload: unknown = response.status === 204 ? undefined : await response.json().catch(() => null);
      if (controller.signal.aborted) throw new Failure(interrupted);
      if (!response.ok) {
        const failure = responseError(response.status, payload, response.headers.get('Retry-After'));
        if (account !== null && failure.retryAt > Date.now()) {
          waits.set(scope, Math.max(failure.retryAt, waits.get(scope) ?? 0));
        }
        throw failure;
      }
      if (response.status !== expectedStatus) throw new Failure(badResponse);
      return payload;
    } catch (error) {
      if (signal?.aborted) throw new Failure(interrupted);
      if (controller.signal.aborted) throw new Failure('응답 시간이 초과되었습니다. 다시 시도해 주세요.');
      if (error instanceof Failure) throw error;
      throw new Failure('네트워크 연결을 확인한 후 다시 시도해 주세요.');
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
    }
  }
}
