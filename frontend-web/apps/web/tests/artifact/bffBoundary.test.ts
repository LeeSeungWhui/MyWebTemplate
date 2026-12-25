/**
 * 파일명: tests/artifact/bffBoundary.test.ts
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: CDN 없이도 재현 가능한 BFF allowlist·리다이렉트·키 설정 계약
 */

import { getRequestIP } from '@tanstack/react-start/server';
import { beforeEach, expect, test, vi } from 'vitest';
import * as authOperations from '../../src/features/auth/authOperations.ts';
import type { ApiOperation } from '../../src/lib/api/client.ts';
import { rawTargetRejection } from '../../src/lib/api/rawTargetRejection.ts';

import { findOperations } from '../../src/server/bffRoutes.server.ts';
import { forwardBff } from '../../src/server/bffTransport.server.ts';
import { canonicalClientIp, resolveClientIp } from '../../src/server/hopSignature.server.ts';
import { isBffOriginAllowed, readHopKey, resolveBffTarget } from '../../src/server/originPolicy.server.ts';

vi.mock('@tanstack/react-start/server', () => ({ getRequestIP: vi.fn(() => '127.0.0.1') }));

const testKey = Buffer.alloc(32, 3).toString('base64url');
const origin = 'http://127.0.0.1:4100';
const dashboard = `${origin}/api/bff/api/v1/task`;
const sid = 'J'.repeat(43);
const bearer = 'header.payload.signature';

beforeEach(() => {
  vi.stubEnv('MYWEB_INTERNAL_HOP_KID', 'unit-test');
  vi.stubEnv('MYWEB_INTERNAL_HOP_SECRET', testKey);
  vi.stubEnv('MYWEB_INTERNAL_HOP_KEYS_JSON', undefined);
  return () => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  };
});

/** 도출 결과와 별도로 적어 둔 BFF 공개 계약. 상수를 바꾸면 이 표도 검토해 함께 고침 */
interface LockedOperation extends ApiOperation {
  /** 허용하지 않은 방식에 돌려줄 Allow 값 */
  allow: string;
}
const TASK_QUERY_LIST = ['page', 'size', 'q', 'taskSt', 'sort'];
const LOCKED_OPERATION_LIST: LockedOperation[] = [
  { method: 'GET', path: '/auth/session', access: 'session', allow: 'GET' },
  { method: 'POST', path: '/auth/login', access: 'session', allow: 'POST' },
  { method: 'POST', path: '/auth/logout', access: 'session', allow: 'POST' },
  { method: 'POST', path: '/auth/revoke-all', access: 'session', allow: 'POST' },
  { method: 'POST', path: '/api/v1/auth/signup', access: 'public', idempotent: true, allow: 'POST' },
  { method: 'POST', path: '/api/v1/auth/password-reset/request', access: 'public', allow: 'POST' },
  { method: 'POST', path: '/api/v1/auth/password-reset/complete', access: 'public', allow: 'POST' },
  { method: 'POST', path: '/api/v1/auth/password-change', access: 'user', allow: 'POST' },
  { method: 'GET', path: '/api/v1/profile/me', access: 'user', allow: 'GET' },
  { method: 'POST', path: '/api/v1/profile/me/update', access: 'user', allow: 'POST' },
  { method: 'GET', path: '/api/v1/task', access: 'user', query: TASK_QUERY_LIST, allow: 'GET, POST' },
  { method: 'POST', path: '/api/v1/task', access: 'user', idempotent: true, allow: 'GET, POST' },
  { method: 'GET', path: '/api/v1/task/stats', access: 'user', allow: 'GET' },
  { method: 'GET', path: '/api/v1/task/{taskId}', access: 'user', allow: 'GET' },
  { method: 'POST', path: '/api/v1/task/{taskId}/update', access: 'user', allow: 'POST' },
  { method: 'POST', path: '/api/v1/task/{taskId}/delete', access: 'user', bodyless: true, allow: 'POST' },
];

// 새 작업 파일을 BFF 도출에 연결하지 않은 경우도 찾도록 폴더에서 직접 모은다.
const operationModules = import.meta.glob<Record<string, ApiOperation>>('../../src/features/*/*Operations.ts', {
  eager: true,
});
const operations = Object.values(operationModules).flatMap((operationModule) => Object.values(operationModule));

test('derives exactly the locked Web operations, each reachable once', () => {
  const byTarget = (left: ApiOperation, right: ApiOperation): number =>
    `${left.path} ${left.method}`.localeCompare(`${right.path} ${right.method}`);
  const locked = LOCKED_OPERATION_LIST.map(({ allow: _allow, ...operation }) => operation);
  expect(operations.toSorted(byTarget)).toEqual(locked.toSorted(byTarget));
  for (const operation of operations) {
    const matches = findOperations(operation.path.replace('{taskId}', '42'));
    expect(matches.filter((candidate) => candidate === operation)).toHaveLength(1);
  }
});

test.each(LOCKED_OPERATION_LIST)(
  'enforces the locked BFF facts of $method $path',
  async ({ method, path, access, query, idempotent, bodyless, allow }) => {
    const target = `${origin}/api/bff${path.replace('{taskId}', '42')}`;
    const upstream = vi.fn(async (url: URL, _init: RequestInit) =>
      url.pathname.startsWith('/internal/bff-session/')
        ? Response.json({ result: { accessToken: bearer, sid, expiresIn: 900 } })
        : Response.json({ status: true }),
    );
    vi.stubGlobal('fetch', upstream);
    const send = (patch: { method?: string; suffix?: string; cookie?: string; body?: string } = {}) => {
      const sentMethod = patch.method ?? method;
      const body =
        'body' in patch ? patch.body : method === 'POST' && !bodyless ? '{"username":"a","password":"b"}' : undefined;
      const headers = new Headers({ origin, 'idempotency-key': 'retry-key' });
      if (body !== undefined) headers.set('content-type', 'application/json');
      if (patch.cookie) headers.set('cookie', patch.cookie);
      const request = new Request(target + (patch.suffix ?? ''), {
        method: sentMethod,
        headers,
        body: sentMethod === 'GET' ? undefined : body,
      });
      return forwardBff(request, request);
    };
    const cookie = `__Host-sid=${sid}`;

    for (const other of ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD'].filter((name) => !allow.includes(name))) {
      const rejected = await send({ method: other, cookie, body: undefined });
      expect([other, rejected.status, rejected.headers.get('allow')]).toEqual([other, 405, allow]);
    }
    expect((await send({ suffix: '?unknown=1', cookie })).status).toBe(400);
    for (const name of TASK_QUERY_LIST)
      expect(resolveBffTarget(`${target}?${name}=1`, method).status).toBe(query?.includes(name) ? 200 : 400);
    if (bodyless) expect((await send({ cookie, body: '{}' })).status).toBe(415);
    expect(upstream).not.toHaveBeenCalled();

    const guest = await send();
    const guestPaths = upstream.mock.calls.map(([url]) => url.pathname);
    if (access === 'public') {
      expect([guest.status, guestPaths]).toEqual([200, [path]]);
      expect(new Headers(upstream.mock.calls[0][1].headers).has('authorization')).toBe(false);
    } else {
      expect(guestPaths.filter((name) => !name.startsWith('/internal/bff-session/'))).toEqual([]);
      if (access === 'user') expect([guest.status, guestPaths]).toEqual([401, []]);
    }

    upstream.mockClear();
    await send({ cookie });
    const calls = upstream.mock.calls.map(([url, init]) => [url.pathname, new Headers(init.headers)] as const);
    if (access === 'session') {
      expect(calls.every(([name]) => name.startsWith('/internal/bff-session/'))).toBe(true);
      return;
    }
    const forwarded = calls.at(-1);
    expect(calls).toHaveLength(access === 'user' ? 2 : 1);
    if (access === 'user') expect(calls[0][0]).toBe('/internal/bff-session/authorize');
    expect(forwarded?.[0]).toBe(path.replace('{taskId}', '42'));
    expect(forwarded?.[1].get('authorization')).toBe(access === 'user' ? `Bearer ${bearer}` : null);
    expect(forwarded?.[1].get('idempotency-key')).toBe(idempotent ? 'retry-key' : null);
  },
);

test('maps every session operation to one private store action', () => {
  const actions = new Map<ApiOperation, string>([
    [authOperations.GET_SESSION, 'session'],
    [authOperations.LOGIN, 'login'],
    [authOperations.LOGOUT, 'logout'],
    [authOperations.REVOKE_ALL, 'revoke-all'],
  ]);
  for (const operation of operations.filter(({ access }) => access === 'session')) {
    const action = actions.get(operation);
    expect(action, operation.path).toBeDefined();
    expect(resolveBffTarget(`${origin}/api/bff${operation.path}`, operation.method)).toEqual({ status: 200, action });
  }
});

test('keeps the raw allowed query and rejects unauthorized or ambiguous paths', () => {
  const allowed = resolveBffTarget(`${dashboard}?q=%ED%95%9C+%2B%20`, 'GET');
  expect(allowed.status).toBe(200);
  expect(allowed.backendUrl?.href).toBe('http://127.0.0.1:4101/api/v1/task?q=%ED%95%9C+%2B%20');
  expect(resolveBffTarget(`${dashboard}?q=one?&taskSt=ready`, 'GET').status).toBe(400);
  expect(resolveBffTarget(`${dashboard}?q=%ED%95%9C&taskSt=ready&page=2&size=5`, 'GET').status).toBe(200);
  expect(resolveBffTarget(`${dashboard}?page=1&page=2`, 'GET').status).toBe(400);
  expect(resolveBffTarget(`${dashboard}?page=1`, 'POST').status).toBe(400);
  expect(resolveBffTarget(`${dashboard}/42`, 'PUT')).toEqual({ status: 405, allow: 'GET' });
  expect(resolveBffTarget(`${dashboard}/42`, 'DELETE')).toEqual({ status: 405, allow: 'GET' });
  expect(resolveBffTarget(`${dashboard}/42`, 'PATCH').status).toBe(405);
  expect(resolveBffTarget(`${dashboard}/42/update`, 'POST').status).toBe(200);
  expect(resolveBffTarget(`${dashboard}/42/update`, 'GET')).toEqual({ status: 405, allow: 'POST' });
  expect(resolveBffTarget(`${dashboard}/42/update?x=1`, 'POST').status).toBe(400);
  expect(resolveBffTarget(`${dashboard}/42/delete`, 'POST').status).toBe(200);
  expect(resolveBffTarget(`${dashboard}/42/delete`, 'PUT')).toEqual({
    status: 405,
    allow: 'POST',
  });
  expect(resolveBffTarget(`${dashboard}/42/delete?x=1`, 'POST').status).toBe(400);
  expect(resolveBffTarget(`${dashboard}/42?size=1`, 'GET').status).toBe(400);
  expect(resolveBffTarget(`${dashboard}/..`, 'GET').status).toBe(400);
  expect(resolveBffTarget(dashboard.replace('127.0.0.1', 'user@127.0.0.1'), 'GET').status).toBe(400);
  expect(resolveBffTarget(dashboard, 'PATCH').status).toBe(405);
  expect(rawTargetRejection('/@vite/client')).toBeUndefined();
  expect(rawTargetRejection('/@react-refresh')).toBeUndefined();
  expect(resolveBffTarget(`${origin}/api/bff/user%40host`, 'GET').status).toBe(400);
  for (const action of ['app/login', 'app/logout', 'app/refresh']) {
    expect(resolveBffTarget(`${origin}/api/bff/api/v1/auth/${action}`, 'POST').status).toBe(404);
  }
  const passwordChange = `${origin}/api/bff/api/v1/auth/password-change`;
  expect(resolveBffTarget(passwordChange, 'POST')).toMatchObject({
    status: 200,
    operation: { access: 'user' },
  });
  expect(resolveBffTarget(passwordChange, 'GET')).toEqual({ status: 405, allow: 'POST' });
  expect(resolveBffTarget(`${origin}/api/bff/api/v1/profile/me`, 'PUT')).toEqual({
    status: 405,
    allow: 'GET',
  });
  expect(resolveBffTarget(`${origin}/api/bff/api/v1/profile/me/update`, 'POST')).toMatchObject({
    status: 200,
    operation: { access: 'user' },
  });
});

test.each([
  ['?status=ready', 'GET', 400],
  ['?status=ready&taskSt=done', 'GET', 400],
  ['?taskSt=ready&taskSt=done', 'GET', 400],
  ['?page=1&page=2', 'GET', 400],
  ['/dataId', 'GET', 404],
  ['/{taskId}', 'GET', 404],
  ['/%7BtaskId%7D/delete', 'POST', 404],
  ['/42/', 'GET', 404],
  ['/042', 'GET', 404],
  ['/%34%32', 'GET', 404],
  ['/42/update/1', 'POST', 404],
  ['/stats/update', 'POST', 404],
  ['/0', 'GET', 404],
  ['/-1/update', 'POST', 404],
  ['/1.5/delete', 'POST', 404],
  ['/9007199254740992/delete', 'POST', 404],
  ['/1/update', 'GET', 405],
  ['/2/delete', 'DELETE', 405],
] as const)('rejects %s %s with %i before any upstream request', async (suffix, method, status) => {
  const upstream = vi.fn();
  vi.stubGlobal('fetch', upstream);
  const request = new Request(`${dashboard}${suffix}`, { method, headers: { origin } });
  expect((await forwardBff(request, request)).status).toBe(status);
  expect(upstream).not.toHaveBeenCalled();
});

test.each([200, 400, 422, 429, 503])('password change HTTP %i expires SID only on successful JSON', async (status) => {
  const upstream = vi
    .fn<(target: URL, init: RequestInit) => Promise<Response>>()
    .mockResolvedValueOnce(Response.json({ result: { accessToken: bearer } }))
    .mockResolvedValueOnce(
      Response.json(
        { status: status === 200 },
        { status, headers: status === 429 ? { 'retry-after': '12' } : undefined },
      ),
    );
  vi.stubGlobal('fetch', upstream);
  const request = new Request(`${origin}/api/bff/api/v1/auth/password-change`, {
    method: 'POST',
    headers: { cookie: `__Host-sid=${sid}`, 'content-type': 'application/json', origin },
    body: JSON.stringify({ currentPassword: 'test-password', newPassword: 'new-test-password' }),
  });

  const response = await forwardBff(request, request);
  expect(response.status).toBe(status);
  expect(response.headers.getSetCookie()).toEqual(
    status === 200 ? ['__Host-sid=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0'] : [],
  );
  expect(response.headers.get('retry-after')).toBe(status === 429 ? '12' : null);
  expect(upstream.mock.calls[1]?.[0].pathname).toBe('/api/v1/auth/password-change');
  if (status === 200) expect(await response.json()).toEqual({ status: true });
});

test('compares writes to the configured public origin, not the request authority', () => {
  const internalUrl = 'http://localhost:4100/api/bff/api/v1/auth/logout';
  expect(isBffOriginAllowed(new Request(internalUrl, { method: 'POST', headers: { origin } }))).toBe(true);
  expect(
    isBffOriginAllowed(new Request(internalUrl, { method: 'POST', headers: { origin: 'http://localhost:4100' } })),
  ).toBe(false);
  expect(isBffOriginAllowed(new Request(internalUrl, { method: 'POST' }))).toBe(false);
});

test('upstream redirects are not followed or returned with Location', async () => {
  const upstream = vi
    .fn<(target: URL, init: RequestInit) => Promise<Response>>()
    .mockResolvedValueOnce(Response.json({ result: { accessToken: bearer }, expiresIn: 900 }))
    .mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: 'https://not-myweb.invalid/' } }))
    .mockResolvedValueOnce(new Response(null, { status: 401 }));
  vi.stubGlobal('fetch', upstream);
  const request = new Request(dashboard, {
    headers: {
      cookie: `__Host-sid=${sid}; mw-theme=dark`,
      authorization: 'untrusted',
      'x-myweb-hop-sig': 'untrusted',
    },
  });
  const response = await forwardBff(request, request);
  expect(response.status).toBe(502);
  expect(response.headers.has('location')).toBe(false);
  expect(upstream).toHaveBeenCalledTimes(2);
  const [sessionUrl, sessionInit] = upstream.mock.calls[0];
  expect(sessionUrl.href).toBe('http://127.0.0.1:4102/internal/bff-session/authorize');
  expect(new Headers(sessionInit.headers).has('cookie')).toBe(false);
  expect(new Headers(sessionInit.headers).has('authorization')).toBe(false);
  const [target, init] = upstream.mock.calls[1];
  expect(target.origin).toBe('http://127.0.0.1:4101');
  expect(init.redirect).toBe('manual');
  const headers = new Headers(init.headers);
  expect(headers.has('cookie')).toBe(false);
  expect(headers.get('authorization')).toBe(`Bearer ${bearer}`);
  expect(headers.get('x-myweb-hop-sig')).toMatch(/^[\w-]{43}$/);
  const next = await forwardBff(request, request);
  expect(upstream).toHaveBeenCalledTimes(3);
  expect(next.status).toBe(401);
  expect(next.headers.get('set-cookie')).toBe('__Host-sid=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0');
});

test.each(['store 503', 'network failure'])(
  'preserves SID during %s for both authorization and logout',
  async (failure) => {
    const upstream = vi.fn();
    if (failure === 'store 503')
      upstream.mockImplementation(() => Promise.resolve(Response.json({ sensitive: sid }, { status: 503 })));
    else upstream.mockRejectedValue(new Error(sid));
    vi.stubGlobal('fetch', upstream);
    const logger = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      for (const request of [
        new Request(dashboard, { headers: { cookie: `__Host-sid=${sid}` } }),
        new Request(`${origin}/api/bff/auth/logout`, {
          method: 'POST',
          headers: { cookie: `__Host-sid=${sid}` },
        }),
      ]) {
        const response = await forwardBff(request, request);
        expect(response.status).toBe(503);
        expect(response.headers.has('set-cookie')).toBe(false);
        expect(await response.text()).not.toContain(sid);
      }
      expect(upstream).toHaveBeenCalledTimes(2);
      expect(JSON.stringify(logger.mock.calls)).not.toContain(sid);
    } finally {
      logger.mockRestore();
    }
  },
);

test('bodyless POST delete reaches the authorized upstream without an adapter body stream', async () => {
  const upstream = vi
    .fn<(target: URL, init: RequestInit) => Promise<Response>>()
    .mockResolvedValueOnce(Response.json({ result: { accessToken: bearer } }))
    .mockResolvedValueOnce(Response.json({ result: { taskId: 42 } }));
  vi.stubGlobal('fetch', upstream);
  const bodyless = new Request(`${dashboard}/42/delete`, {
    method: 'POST',
    body: '',
    headers: { 'content-length': '0', cookie: `__Host-sid=${sid}` },
  });
  expect((await forwardBff(bodyless, bodyless)).status).toBe(200);
  const [deleteTarget, deleteInit] = upstream.mock.calls[1] ?? [];
  expect(deleteTarget?.pathname).toBe('/api/v1/task/42/delete');
  expect(deleteInit?.method).toBe('POST');
  expect(deleteInit?.body).toBeNull();
  const framed = new Request(`${dashboard}/42/delete`, {
    method: 'POST',
    body: '{}',
    headers: {
      'content-length': '2',
      'content-type': 'application/json',
      cookie: `__Host-sid=${sid}`,
    },
  });
  expect((await forwardBff(framed, framed)).status).toBe(415);
  expect(upstream).toHaveBeenCalledTimes(2);
});

test.each<HeadersInit>([
  {},
  { 'content-length': '0' },
  { 'content-type': 'application/json' },
  {
    'content-type': 'application/json',
    'content-length': '0',
  },
])('accepts a truly empty delete: %j', async (headers) => {
  const upstream = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ result: { accessToken: bearer } }))
    .mockResolvedValueOnce(Response.json({ result: { taskId: 42 } }));
  vi.stubGlobal('fetch', upstream);
  const request = new Request(`${dashboard}/42/delete`, {
    method: 'POST',
    headers: { ...headers, cookie: `__Host-sid=${sid}` },
  });
  expect((await forwardBff(request, request)).status).toBe(200);
  expect(upstream.mock.calls[1][1].body).toBeNull();
});

test.each([
  ['delete', { 'transfer-encoding': 'chunked' }, undefined],
  ['delete', { 'content-length': '1' }, undefined],
  ['delete', {}, '{}'],
  ['delete', { 'content-length': '0' }, '{}'],
  ['update', { 'content-type': 'text/plain' }, '{}'],
] as const)('rejects invalid %s locally: %j', async (action, headers, body) => {
  const upstream = vi.fn();
  vi.stubGlobal('fetch', upstream);
  const request = new Request(`${dashboard}/42/${action}`, {
    method: 'POST',
    headers: { ...headers, cookie: `__Host-sid=${sid}` },
    body,
  });
  expect((await forwardBff(request, request)).status).toBe(415);
  expect(upstream).not.toHaveBeenCalled();
});

for (const surface of ['public', 'private']) {
  const send = async (patch: object, status = 422, media = 'application/json', challenge = 'Basic') => {
    const upstream = vi.fn((_target: URL, init: RequestInit) => {
      const requestId = new Headers(init.headers).get('x-request-id');
      return Promise.resolve(
        Response.json(
          {
            status: false,
            code: 'AUTH_422_INVALID_INPUT',
            message: '잘못된 입력입니다',
            requestId,
            ...patch,
          },
          { status, headers: { 'content-type': media, 'www-authenticate': challenge } },
        ),
      );
    });
    vi.stubGlobal('fetch', upstream);
    const request = new Request(`${origin}/api/bff/${surface === 'private' ? 'auth/login' : 'api/v1/auth/signup'}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username: 'test@example.invalid', password: 'fixture' }),
    });
    return forwardBff(request, request);
  };

  test.each([
    { status: true },
    { code: 'x' },
    { code: 'INVALID-CODE' },
    { message: ' ' },
    { message: 1 },
    { message: '가'.repeat(201) },
    { message: '<tag>' },
    { message: 'a\nb' },
    { message: 'Exception' },
    { requestId: '123e4567-e89b-42d3-a456-426614174000' },
    { requestId: null },
  ])(`${surface} rejects one invalid field: %j`, async (patch) => {
    const response = await send(patch);
    expect(response.headers.get('x-request-id')).toBeTruthy();
    expect(await response.json()).toEqual({
      status: false,
      code: 'BFF_422',
      message: '요청을 처리하지 못했습니다.',
      requestId: response.headers.get('x-request-id'),
    });
  });

  test(`${surface} bounds Unicode, rejects redirects and checks exact media types`, async () => {
    const message = '\u{20000}'.repeat(200);
    const valid = await send({ message: `  ${message}  ` });
    expect((await valid.json()).message).toBe(message);
    for (const media of ['text/plain', 'application/jsonp']) {
      expect((await (await send({}, 422, media)).json()).code).toBe('BFF_422');
    }
    const redirect = await send({}, 307);
    expect(redirect.status).toBe(502);
    expect((await redirect.json()).code).toBe('BFF_502');
    const denied = await send({}, 401);
    expect(denied.headers.has('www-authenticate')).toBe(false);
    if (surface === 'public') {
      const challenge = await send({}, 401, 'application/json', 'Bearer');
      expect(challenge.headers.get('www-authenticate')).toBe('Bearer');
    } else {
      const internal = await send({ message: 'PRIVATE_FIXTURE_BODY' }, 500);
      expect(internal.status).toBe(503);
      expect(await internal.text()).not.toContain('PRIVATE_FIXTURE_BODY');
    }
  });
}
test('projects only a correlated safe backend error envelope', async () => {
  const upstream = vi.fn((target: URL, init: RequestInit) => {
    const requestId = new Headers(init.headers).get('x-request-id');
    if (target.pathname === '/internal/bff-session/authorize')
      return Promise.resolve(Response.json({ result: { accessToken: bearer } }));
    return Promise.resolve(
      Response.json(
        {
          status: false,
          code: 'TASK_404_NOT_FOUND',
          message: '데이터를 찾을 수 없습니다',
          requestId,
        },
        { status: 404 },
      ),
    );
  });
  vi.stubGlobal('fetch', upstream);
  const request = new Request(`${dashboard}/42`, { headers: { cookie: `__Host-sid=${sid}` } });
  const response = await forwardBff(request, request);
  expect(response.status).toBe(404);
  expect(response.headers.get('cache-control')).toBe('private, no-store');
  const body = await response.json();
  expect(body).toEqual({
    status: false,
    code: 'TASK_404_NOT_FOUND',
    message: '데이터를 찾을 수 없습니다',
    requestId: response.headers.get('x-request-id'),
  });
});

test('masks an uncorrelated or unsafe upstream failure body', async () => {
  const upstream = vi
    .fn<(target: URL, init: RequestInit) => Promise<Response>>()
    .mockResolvedValueOnce(Response.json({ result: { accessToken: bearer } }))
    .mockResolvedValueOnce(Response.json({ message: 'PRIVATE_FIXTURE_BODY' }, { status: 500 }));
  vi.stubGlobal('fetch', upstream);
  const request = new Request(`${dashboard}/42`, { headers: { cookie: `__Host-sid=${sid}` } });
  const response = await forwardBff(request, request);
  expect(response.status).toBe(500);
  const body = await response.json();
  expect(body.code).toBe('BFF_500');
  expect(body.message).not.toContain('PRIVATE_FIXTURE_BODY');
  expect(JSON.stringify(body)).not.toContain('PRIVATE_FIXTURE_BODY');
  expect(body.requestId).toBe(response.headers.get('x-request-id'));
});

test('projects a correlated safe private login failure envelope', async () => {
  const upstream = vi.fn((_target: URL, init: RequestInit) => {
    const requestId = new Headers(init.headers).get('x-request-id');
    return Promise.resolve(
      Response.json(
        {
          status: false,
          code: 'AUTH_401_INVALID',
          message: '아이디 또는 비밀번호가 올바르지 않습니다',
          requestId,
        },
        { status: 401 },
      ),
    );
  });
  vi.stubGlobal('fetch', upstream);
  const request = new Request(`${origin}/api/bff/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      username: 'test@example.invalid',
      password: 'wrong-password',
      rememberMe: false,
    }),
  });
  const response = await forwardBff(request, request);
  expect(response.status).toBe(401);
  expect(response.headers.has('set-cookie')).toBe(false);
  const body = await response.json();
  expect(body).toEqual({
    status: false,
    code: 'AUTH_401_INVALID',
    message: '아이디 또는 비밀번호가 올바르지 않습니다',
    requestId: response.headers.get('x-request-id'),
  });
});

test('a rate-limited session probe preserves SID and Retry-After', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(new Response(null, { status: 429, headers: { 'Retry-After': '12' } })),
  );
  const request = new Request(`${origin}/api/bff/auth/session`, {
    headers: { cookie: `__Host-sid=${sid}` },
  });
  const response = await forwardBff(request, request);
  expect(response.status).toBe(429);
  expect(response.headers.get('retry-after')).toBe('12');
  expect(response.headers.has('set-cookie')).toBe(false);
});
test('login returns only the secure display-independent SID cookie, without upstream JSON', async () => {
  const upstream = vi
    .fn<(target: URL, init: RequestInit) => Promise<Response>>()
    .mockResolvedValue(Response.json({ result: { sid, expiresIn: 600, accessToken: bearer } }));
  vi.stubGlobal('fetch', upstream);
  const request = new Request(`${origin}/api/bff/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: 'mw-theme=dark' },
    body: JSON.stringify({
      username: 'test@example.invalid',
      password: 'test-password',
      rememberMe: true,
    }),
  });
  const response = await forwardBff(request, request);
  expect(response.status).toBe(204);
  expect(await response.text()).toBe('');
  expect(response.headers.getSetCookie()).toEqual([
    `__Host-sid=${sid}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=600`,
  ]);
  expect(upstream.mock.calls[0][0].href).toBe('http://127.0.0.1:4102/internal/bff-session/login');
  expect(new Headers(upstream.mock.calls[0][1].headers).has('cookie')).toBe(false);
});

test.each([
  [
    'public',
    new Request(`${origin}/api/bff/api/v1/auth/password-reset/request`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"email":"a@example.com"}',
    }),
  ],
  ['session', new Request(dashboard, { headers: { cookie: `__Host-sid=${sid}` } })],
])('a %s call from an unknown peer answers 503 without reaching an upstream', async (_access, request) => {
  const upstream = vi.fn<typeof fetch>();
  vi.stubGlobal('fetch', upstream);
  vi.mocked(getRequestIP).mockReturnValueOnce(undefined);
  const response = await forwardBff(request, request);
  expect(response.status).toBe(503);
  expect(upstream).not.toHaveBeenCalled();
});

test('trusts only the explicitly enabled loopback proxy and prefers valid X-Real-IP', () => {
  const headers = new Headers({
    'x-real-ip': '2001:0DB8:0:0:0:0:0:CAFE',
    'x-forwarded-for': '203.0.113.7, 192.0.2.9',
  });
  expect(resolveClientIp('::ffff:127.0.0.1', headers, false)).toBe('127.0.0.1');
  expect(resolveClientIp('192.0.2.25', headers, true)).toBe('192.0.2.25');
  expect(resolveClientIp('::ffff:127.0.0.1', headers, true)).toBe('2001:db8::cafe');
  headers.set('x-real-ip', 'invalid');
  expect(resolveClientIp('::1', headers, true)).toBe('192.0.2.9');
  expect(canonicalClientIp('::ffff:192.0.2.10')).toBe('192.0.2.10');
});

test('a configured key set never silently falls back to an unrelated key', () => {
  expect(() =>
    readHopKey({
      MYWEB_INTERNAL_HOP_KID: 'missing',
      MYWEB_INTERNAL_HOP_KEYS_JSON: '{}',
      MYWEB_INTERNAL_HOP_SECRET: testKey,
    }),
  ).toThrow('Missing active Hop signing key');
  expect(() => readHopKey({ MYWEB_INTERNAL_HOP_KID: 'test', MYWEB_INTERNAL_HOP_SECRET: `${testKey}=` })).toThrow(
    'Invalid Hop signing key',
  );
});

test.each(['GET', 'POST'])('rejects unregistered feature paths before upstream %s', async (method) => {
  const upstream = vi.fn();
  vi.stubGlobal('fetch', upstream);
  const request = new Request(`${origin}/api/bff/api/v1/contacts`, {
    method,
    headers: { cookie: `__Host-sid=${sid}` },
  });
  const response = await forwardBff(request, request);
  expect(response.status).toBe(404);
  expect(upstream).not.toHaveBeenCalled();
});

test.each([
  { sid: 'invalid', expiresIn: 1 },
  { sid, expiresIn: 0 },
  { sid, expiresIn: 1.5 },
  { sid, expiresIn: '900' },
])('rejects an invalid session result without setting a cookie', async (result) => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ result })));
  const request = new Request(`${origin}/api/bff/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: 'demo@example.invalid', password: 'test-password', rememberMe: false }),
  });
  const response = await forwardBff(request, request);
  expect(response.status).toBe(503);
  expect(response.headers.has('set-cookie')).toBe(false);
  expect(await response.text()).not.toContain(sid);
});

test.each([null, {}, { accessToken: 'invalid.token' }, { accessToken: 4 }])(
  'rejects invalid authorization without forwarding it',
  async (result) => {
    const upstream = vi.fn().mockResolvedValue(Response.json({ result }));
    vi.stubGlobal('fetch', upstream);
    const request = new Request(dashboard, { headers: { cookie: `__Host-sid=${sid}` } });
    const response = await forwardBff(request, request);
    expect(response.status).toBe(503);
    expect(upstream).toHaveBeenCalledOnce();
    expect(await response.text()).not.toContain('invalid.token');
  },
);

test('forwards idempotency-key only to registered creates and signup', async () => {
  const upstream = vi
    .fn<(target: URL, init: RequestInit) => Promise<Response>>()
    .mockResolvedValueOnce(Response.json({ result: { accessToken: bearer } }))
    .mockResolvedValueOnce(Response.json({ status: true }, { status: 201 }))
    .mockResolvedValueOnce(Response.json({ status: true }, { status: 201 }))
    .mockResolvedValueOnce(Response.json({ status: true }, { status: 200 }));
  vi.stubGlobal('fetch', upstream);
  const idempotencyHeaders = {
    cookie: `__Host-sid=${sid}`,
    origin,
    'content-type': 'application/json',
    'idempotency-key': 'retry-key',
  };
  const dashboardRequest = new Request(`${origin}/api/bff/api/v1/task`, {
    method: 'POST',
    headers: idempotencyHeaders,
    body: JSON.stringify({ taskNm: '새 업무', taskSt: 'ready' }),
  });
  await forwardBff(dashboardRequest, dashboardRequest);
  expect(new Headers(upstream.mock.calls[1]?.[1].headers).get('idempotency-key')).toBe('retry-key');

  const signupRequest = new Request(`${origin}/api/bff/api/v1/auth/signup`, {
    method: 'POST',
    headers: idempotencyHeaders,
    body: JSON.stringify({ userNm: '테스트', emailTxt: 'test@example.com', password: 'password1' }),
  });
  await forwardBff(signupRequest, signupRequest);
  expect(new Headers(upstream.mock.calls[2]?.[1].headers).get('idempotency-key')).toBe('retry-key');

  const resetRequest = new Request(`${origin}/api/bff/api/v1/auth/password-reset/request`, {
    method: 'POST',
    headers: idempotencyHeaders,
    body: JSON.stringify({ email: 'test@example.com' }),
  });
  await forwardBff(resetRequest, resetRequest);
  expect(new Headers(upstream.mock.calls[3]?.[1].headers).has('idempotency-key')).toBe(false);
});

test.each([
  ['text/plain', '{}', 415],
  ['application/json', '{', 422],
  ['application/json', JSON.stringify({ username: 3, password: true }), 422],
  ['application/json', JSON.stringify({ username: 'demo', password: 'demo-password', rememberMe: 'true' }), 422],
] as const)(
  'rejects unsupported media or incorrect login input before the private request: %s',
  async (media, body, status) => {
    const upstream = vi.fn();
    vi.stubGlobal('fetch', upstream);
    const request = new Request(`${origin}/api/bff/auth/login`, {
      method: 'POST',
      headers: { 'content-type': media },
      body,
    });
    expect((await forwardBff(request, request)).status).toBe(status);
    expect(upstream).not.toHaveBeenCalled();
  },
);

test.each(['{', '{}', '{"status":true,"result":null}'])(
  'rejects a damaged 200 storage body for both login and authorization',
  async (body) => {
    const upstream = vi.fn(
      async () => new Response(body, { status: 200, headers: { 'content-type': 'application/json' } }),
    );
    vi.stubGlobal('fetch', upstream);
    const login = new Request(`${origin}/api/bff/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username: 'demo', password: 'demo-password', rememberMe: false }),
    });
    const read = new Request(dashboard, { headers: { cookie: `__Host-sid=${sid}` } });
    for (const request of [login, read]) {
      const response = await forwardBff(request, request);
      expect(response.status).toBe(503);
      expect(response.headers.has('set-cookie')).toBe(false);
    }
    expect(upstream).toHaveBeenCalledTimes(2);
  },
);
