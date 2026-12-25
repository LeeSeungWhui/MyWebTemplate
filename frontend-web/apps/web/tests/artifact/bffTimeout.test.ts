/**
 * 파일명: tests/artifact/bffTimeout.test.ts
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 실제 HTTP 연결에서 늦거나 끊기거나 깨진 업스트림 응답의 BFF 결과
 */

import { once } from 'node:events';
import { createServer, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { forwardBff } from '../../src/server/bffTransport.server.ts';

vi.mock('@tanstack/react-start/server', () => ({ getRequestIP: () => '127.0.0.1' }));

const origin = 'http://127.0.0.1:4100';
const cookie = `__Host-sid=${'J'.repeat(43)}`;
const PUBLIC_LIMIT = 10_000;
const STORE_LIMIT = 5_000;
const UNAVAILABLE = '서비스에 일시적으로 연결할 수 없습니다.';
const REJECTED = '요청을 처리하지 못했습니다.';

/** 업스트림 두 곳이 요청을 받은 뒤 하는 일 */
let upstream: { store: (reply: ServerResponse) => void; api: (reply: ServerResponse) => void };
let server: Server;
/** AbortSignal.timeout에 전달된 제한 시간 */
let limitList: number[];
/** 이번 시험에서 바로 끝낼 제한 시간 */
let expiringLimit: number | undefined;
/** 공개 API의 응답 헤더를 받은 직후 할 일 */
let onHeaders: () => void;
let logged: ReturnType<typeof vi.spyOn>;

const json = { 'content-type': 'application/json; charset=utf-8' };
const authorize = (reply: ServerResponse) =>
  reply.writeHead(200, json).end(JSON.stringify({ result: { accessToken: 'header.payload.signature' } }));
const hang = () => {};
/** @description 본문 일부만 보내고 연결을 유지하거나 끊음 */
const partial =
  (status: number, isCut = false) =>
  (reply: ServerResponse) => {
    reply.writeHead(status, { ...json, 'retry-after': '3' });
    reply.write('{"status":false,"message":"PRIVATE_FIXTURE', () => isCut && reply.destroy());
  };

beforeEach(async () => {
  vi.stubEnv('MYWEB_INTERNAL_HOP_KID', 'unit-test');
  vi.stubEnv('MYWEB_INTERNAL_HOP_SECRET', Buffer.alloc(32, 3).toString('base64url'));
  vi.stubEnv('MYWEB_INTERNAL_HOP_KEYS_JSON', undefined);
  logged = vi.spyOn(console, 'warn').mockImplementation(() => {});
  upstream = { store: authorize, api: hang };
  server = createServer((request, reply) =>
    request.url?.startsWith('/internal/') ? upstream.store(reply) : upstream.api(reply),
  );
  await once(server.listen(0, '127.0.0.1'), 'listening');
  const { port } = server.address() as AddressInfo;
  const connect = globalThis.fetch;
  vi.stubGlobal('fetch', async (url: URL, init: RequestInit) => {
    const reply = await connect(new URL(url.pathname, `http://127.0.0.1:${port}`), init);
    if (url.pathname.startsWith('/api/')) onHeaders();
    return reply;
  });
  onHeaders = () => {};
  limitList = [];
  expiringLimit = undefined;
  // 실제 소켓을 끊는 플랫폼 타이머가 대상이므로 가짜 시계 대신 제한 시간만 줄인다.
  const startTimer = AbortSignal.timeout.bind(AbortSignal);
  vi.spyOn(AbortSignal, 'timeout').mockImplementation((limit) => {
    limitList.push(limit);
    return startTimer(limit === expiringLimit ? 100 : limit);
  });
});

afterEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  server.closeAllConnections();
  await once(server.close(), 'close');
});

/** @description 성공하면 쿠키를 만료시키는 비밀번호 변경으로 쿠키 유지까지 확인 */
const changePassword = (signal?: AbortSignal): Promise<Response> => {
  const request = new Request(`${origin}/api/bff/api/v1/auth/password-change`, {
    method: 'POST',
    headers: { ...json, origin, cookie },
    body: JSON.stringify({ currentPassword: 'old-password', newPassword: 'new-password' }),
    signal,
  });
  return forwardBff(request, request);
};

/** @description 내부 문구와 쿠키 변경이 없는 고정 오류 봉투 확인 */
const expectFailure = async (reply: Response, status: number, message: string, event: string): Promise<void> => {
  expect(reply.status).toBe(status);
  expect(await reply.json()).toEqual({
    status: false,
    code: `BFF_${status}`,
    message,
    requestId: reply.headers.get('x-request-id'),
  });
  expect(reply.headers.get('x-request-id')).toMatch(/^[\da-f-]{36}$/);
  expect(reply.headers.get('content-type')).toBe('application/json');
  for (const name of ['set-cookie', 'location', 'retry-after']) expect(reply.headers.has(name)).toBe(false);
  expect(logged.mock.calls).toEqual(event ? [[`myweb:bff:${event}`]] : []);
};

test.each([
  ['no response', hang],
  ['a stalled success body', partial(200)],
  ['a stalled error body', partial(500)],
])('%s becomes 504 after ten seconds and keeps the session', async (_name, api) => {
  upstream.api = api;
  expiringLimit = PUBLIC_LIMIT;
  await expectFailure(await changePassword(), 504, UNAVAILABLE, 'upstream-timeout');
  expect(limitList).toEqual([STORE_LIMIT, PUBLIC_LIMIT]);
});

test.each([
  ['a cut success body', partial(200, true), 'upstream-unavailable'],
  ['a refused connection', (reply: ServerResponse) => reply.destroy(), 'upstream-unavailable'],
  [
    'malformed JSON',
    (reply: ServerResponse) => reply.writeHead(200, json).end('{"status":true,'),
    'invalid-upstream-response',
  ],
  ['an empty JSON body', (reply: ServerResponse) => reply.writeHead(200, json).end(), 'invalid-upstream-response'],
  ['a redirect', (reply: ServerResponse) => reply.writeHead(302, { location: '/PRIVATE_FIXTURE' }).end(), ''],
])('%s becomes 502 and keeps the session', async (_name, api, event) => {
  upstream.api = api;
  await expectFailure(await changePassword(), 502, REJECTED, event);
});

test('an error status survives a cut body without its text', async () => {
  upstream.api = partial(500, true);
  const reply = await changePassword();
  expect(reply.status).toBe(500);
  expect((await reply.json()).code).toBe('BFF_500');
  expect(reply.headers.has('set-cookie')).toBe(false);
});

test('a complete reply passes unchanged', async () => {
  const text = '{ "status": true, "result": { "taskAmt": 1.50, "taskNm": "한글" } }';
  upstream.api = (reply) => reply.writeHead(200, json).end(text);
  const reply = await changePassword();
  expect(reply.status).toBe(200);
  expect(reply.headers.get('content-type')).toBe('application/json; charset=utf-8');
  expect(await reply.text()).toBe(text);
  expect(reply.headers.getSetCookie()).toHaveLength(1);
});

test.each(['before the response', 'during the body'])('a request canceled %s is never a timeout', async (moment) => {
  const caller = new AbortController();
  if (moment === 'during the body') {
    upstream.api = partial(200);
    onHeaders = () => caller.abort();
  } else upstream.api = () => caller.abort();
  await expectFailure(await changePassword(caller.signal), 502, REJECTED, 'upstream-unavailable');
});

test('the session store keeps its own limit and stays 503', async () => {
  upstream.store = hang;
  expiringLimit = STORE_LIMIT;
  const reply = await changePassword();
  expect(reply.status).toBe(503);
  expect((await reply.json()).code).toBe('BFF_503');
  expect(reply.headers.has('set-cookie')).toBe(false);
  expect(limitList).toEqual([STORE_LIMIT]);
});

test.each([
  [
    'answers 503',
    (reply: ServerResponse) => reply.writeHead(503, json).end('{"status":false,"message":"PRIVATE_FIXTURE"}'),
    '',
  ],
  ['never answers', hang, 'upstream-unavailable'],
])('a revoke-all whose store %s names the request it received', async (_name, answer, event) => {
  let receivedId: string | string[] | undefined;
  upstream.store = (reply) => {
    receivedId = reply.req.headers['x-request-id'];
    answer(reply);
  };
  expiringLimit = STORE_LIMIT;
  const request = new Request(`${origin}/api/bff/auth/revoke-all`, { method: 'POST', headers: { origin, cookie } });
  const reply = await forwardBff(request, request);
  await expectFailure(reply, 503, UNAVAILABLE, event);
  expect(reply.headers.get('x-request-id')).toBe(receivedId);
});

test('a session the store already rejected stays 401 when its body never ends', async () => {
  upstream.store = partial(401);
  expiringLimit = STORE_LIMIT;
  const reply = await changePassword();
  expect(reply.status).toBe(401);
  expect(reply.headers.getSetCookie()).toEqual([expect.stringContaining('Max-Age=0')]);
});
