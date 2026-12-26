import { badResponse, Failure, interrupted, LostResponse } from '../lib/failure.ts';
import { isObject } from './response.ts';

function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

// The Web BFF's rule (bffError.server.ts), minus its request-ID echo: the App sends no request ID.
// Control characters, lone surrogates, markup and raw diagnostics are never reflected.
function serverError(contentType: string | null, value: unknown) {
  const type = contentType?.split(';', 1)[0]?.trim().toLowerCase() ?? '';
  if (type !== 'application/json' && !type.endsWith('+json')) return;
  if (!isObject(value) || value.status !== false || typeof value.message !== 'string') return;
  const { code, requestId } = value;
  const message = value.message.trim();
  if (
    typeof code !== 'string' ||
    !/^[A-Z][A-Z0-9_]{2,63}$/.test(code) ||
    typeof requestId !== 'string' ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(requestId) ||
    !message ||
    Array.from(message).length > 200 ||
    /[\p{Cc}\p{Cs}<>]|traceback|exception/iu.test(message)
  )
    return;
  return { message, code, requestId };
}

function defaultMessage(status: number) {
  if (status === 429) return '요청이 많습니다. 잠시 기다려 주세요.';
  if (status === 401) return '인증 정보를 확인해 주세요.';
  if (status === 404) return '해당 항목을 찾을 수 없습니다.';
  return status >= 500
    ? '서비스가 일시적으로 불안정합니다. 잠시 후 다시 시도해 주세요.'
    : '요청을 처리하지 못했습니다. 입력 내용을 확인해 주세요.';
}

function retryTime(retry: string | null) {
  const now = Date.now();
  const until = retry && /^\d+$/.test(retry) ? now + Number(retry) * 1000 : Date.parse(retry ?? '');
  return Number.isFinite(until) ? until : now + 60000;
}

function responseError({ status, headers }: Response, value: unknown) {
  const accepted = serverError(headers.get('Content-Type'), value);
  return new Failure(accepted?.message ?? defaultMessage(status), {
    status,
    code: accepted?.code,
    requestId: accepted?.requestId,
    retryAt: status === 429 ? retryTime(headers.get('Retry-After')) : undefined,
  });
}

type Options = {
  body?: object;
  token?: string;
  key?: string;
  signal?: AbortSignal;
  timeout?: number;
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
    const { body, token, key, signal, timeout = 15000, account } = options;
    const { send, waits } = this;
    const scope = `${method} ${path.split('?')[0]} ${account?.trim().toLowerCase() ?? ''}`;
    const until = waits.get(scope);
    if (until && until > Date.now())
      throw new Failure('잠시 기다린 뒤 다시 시도해 주세요.', { status: 429, retryAt: until });
    waits.delete(scope);
    if (signal?.aborted) throw new Failure(interrupted);
    const controller = new AbortController();
    const abort = () => controller.abort();
    signal?.addEventListener('abort', abort);
    const timer = setTimeout(abort, timeout);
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
      const text = await response.text().catch((error: unknown) => {
        // The status alone settles a refused request; only a cut-off success is a lost response.
        if (response.ok) throw error;
        return '';
      });
      if (signal?.aborted) throw new Failure(interrupted);
      const payload = parse(text);
      if (!response.ok) {
        const failure = responseError(response, payload);
        if (account !== null && failure.retryAt > Date.now()) {
          waits.set(scope, Math.max(failure.retryAt, waits.get(scope) ?? 0));
        }
        throw failure;
      }
      if (response.status !== expectedStatus) throw new Failure(badResponse);
      return payload;
    } catch (error) {
      if (signal?.aborted) throw new Failure(interrupted);
      if (error instanceof Failure) throw error;
      throw new LostResponse(
        controller.signal.aborted
          ? '응답 시간이 초과되었습니다. 다시 시도해 주세요.'
          : '네트워크 연결을 확인한 후 다시 시도해 주세요.',
      );
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
    }
  }
}
