/**
 * 파일명: src/api/transport.ts
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 공개 API 요청의 주소·헤더·시간 제한·429 대기와 오류 판정
 */

import { badResponse, Failure, interrupted, LostResponse } from '../lib/failure.ts';
import { isObject } from './response.ts';

/** 요청마다 달라지는 값 */
interface RequestOptions {
  /** JSON 본문 */
  body?: object;
  /** Bearer access token */
  token?: string;
  /** 멱등 키 */
  key?: string;
  /** 호출자의 취소 신호 */
  signal?: AbortSignal;
  /** 시간 제한(ms). 기본 15초 */
  timeout?: number;
  /** 게스트 이메일. 429 대기를 계정별로 나눈다. null이면 재설정 링크·토큰처럼 대기를 저장하지 않는다. */
  account?: string | null;
}

/**
 * @description JSON 해석
 * @param text - 응답 본문
 * @returns 해석한 값. JSON이 아니면 undefined
 * @throws 없음
 */
const parse = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

/**
 * @description 화면에 그대로 보여도 되는 서버 오류의 판정. 제어 문자, 단독 서로게이트, 마크업, 원시 진단은 거절한다.
 * Web BFF(bffError.server.ts)와 같은 규칙이며, 앱은 요청 ID를 보내지 않으므로 그 일치 검사만 뺀다.
 * @param contentType - 응답의 Content-Type
 * @param value - 해석한 본문
 * @returns 승인한 문구·코드·요청 ID. 하나라도 어긋나면 undefined
 * @throws 없음
 */
const serverError = (contentType: string | null, value: unknown) => {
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
};

/**
 * @description 서버 문구를 쓸 수 없을 때의 상태별 안내
 * @param status - HTTP 상태
 * @returns 기본 문구
 * @throws 없음
 */
const defaultMessage = (status: number) => {
  if (status === 429) return '요청이 많습니다. 잠시 기다려 주세요.';
  if (status === 401) return '인증 정보를 확인해 주세요.';
  if (status === 404) return '해당 항목을 찾을 수 없습니다.';
  return status >= 500
    ? '서비스가 일시적으로 불안정합니다. 잠시 후 다시 시도해 주세요.'
    : '요청을 처리하지 못했습니다. 입력 내용을 확인해 주세요.';
};

/**
 * @description Retry-After의 초 또는 날짜를 바꾼 재시도 시각
 * @param retry - 헤더 값
 * @returns epoch ms. 읽을 수 없으면 60초 뒤
 * @throws 없음
 */
const retryTime = (retry: string | null) => {
  const now = Date.now();
  const until = retry && /^\d+$/.test(retry) ? now + Number(retry) * 1000 : Date.parse(retry ?? '');
  return Number.isFinite(until) ? until : now + 60000;
};

/**
 * @description 실패한 응답을 바꾼 화면용 오류
 * @param response - HTTP 응답
 * @param value - 해석한 본문
 * @returns 상태와 재시도 시각을 담은 Failure
 * @throws 없음
 */
const responseError = ({ status, headers }: Response, value: unknown) => {
  const accepted = serverError(headers.get('Content-Type'), value);
  return new Failure(accepted?.message ?? defaultMessage(status), {
    status,
    code: accepted?.code,
    requestId: accepted?.requestId,
    retryAt: status === 429 ? retryTime(headers.get('Retry-After')) : undefined,
  });
};

/** 공개 API 전송. 쿠키를 쓰지 않고 응답 봉투의 해석은 호출한 작업이 맡는다. */
class Transport {
  private readonly origin: string;
  private readonly send: typeof fetch;
  private waits = new Map<string, number>();
  constructor(origin: string, send: typeof fetch = fetch) {
    this.origin = origin;
    this.send = send;
  }
  /** 로그인이 바뀔 때 429 대기 초기화 */
  resetWaits() {
    // 새 Map으로 바꿔, 늦게 도착한 이전 응답이 다음 세션의 대기를 만들지 못하게 한다.
    this.waits = new Map();
  }
  /** 요청 한 번. 기대한 상태가 아니거나 응답을 끝까지 받지 못하면 Failure를 던진다. */
  async request(
    method: 'GET' | 'POST',
    path: string,
    expectedStatus: 200 | 201 | 204,
    options: RequestOptions = {},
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
        // 거절된 요청은 상태만으로 확정된다. 성공 응답이 끊긴 경우만 응답 유실이다.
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

export { Transport };
