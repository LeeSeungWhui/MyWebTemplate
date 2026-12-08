/**
 * 파일명: tests/artifact/bffBoundary.test.ts
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: CDN 없이도 재현 가능한 BFF allowlist·리다이렉트·키 설정 계약
 */

import { beforeEach, expect, test, vi } from 'vitest';
import { rawTargetRejection } from '../../src/lib/api/requestTarget';
import { forwardBff } from '../../src/server/bffTransport.server';
import { canonicalClientIp, resolveClientIp } from '../../src/server/hopSignature.server';
import {
  isBffOriginAllowed,
  readHopKey,
  resolveBffTarget,
} from '../../src/server/originPolicy.server';

vi.mock('@tanstack/react-start/server', () => ({ getRequestIP: () => '127.0.0.1' }));

const testKey = Buffer.alloc(32, 3).toString('base64url');
const origin = 'http://127.0.0.1:4100';
const dashboard = `${origin}/api/bff/api/v1/dashboard`;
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

test('keeps the raw allowed query and rejects unauthorized or ambiguous paths', () => {
  const allowed = resolveBffTarget(`${dashboard}?q=%ED%95%9C+%2B%20`, 'GET');
  expect(allowed.status === 200 && 'backendUrl' in allowed ? allowed.backendUrl.href : '').toBe(
    'http://127.0.0.1:4101/api/v1/dashboard?q=%ED%95%9C+%2B%20',
  );
  expect(resolveBffTarget(`${dashboard}?q=one?&status=ready`, 'GET').status).toBe(400);
  expect(
    resolveBffTarget(`${dashboard}?q=%ED%95%9C&status=ready&page=2&size=5`, 'GET').status,
  ).toBe(200);
  expect(resolveBffTarget(`${dashboard}?page=1&page=2`, 'GET').status).toBe(400);
  expect(resolveBffTarget(`${dashboard}?page=1`, 'POST').status).toBe(400);
  expect(resolveBffTarget(`${dashboard}/42`, 'PUT').status).toBe(200);
  expect(resolveBffTarget(`${dashboard}/42`, 'PATCH').status).toBe(405);
  expect(resolveBffTarget(`${dashboard}/42?size=1`, 'GET').status).toBe(400);
  expect(resolveBffTarget(`${dashboard}/..`, 'GET').status).toBe(400);
  expect(resolveBffTarget(dashboard.replace('127.0.0.1', 'user@127.0.0.1'), 'GET').status).toBe(
    400,
  );
  expect(resolveBffTarget(dashboard, 'PATCH').status).toBe(405);
  expect(rawTargetRejection('/@vite/client')).toBeUndefined();
  expect(rawTargetRejection('/@react-refresh')).toBeUndefined();
  expect(resolveBffTarget(`${origin}/api/bff/user%40host`, 'GET').status).toBe(400);
  for (const action of ['login', 'logout', 'refresh']) {
    expect(resolveBffTarget(`${origin}/api/bff/api/v1/auth/${action}`, 'POST').status).toBe(404);
  }
  const passwordChange = `${origin}/api/bff/api/v1/auth/password-change`;
  expect(resolveBffTarget(passwordChange, 'POST')).toMatchObject({
    status: 200,
    isProtected: true,
  });
  expect(resolveBffTarget(passwordChange, 'GET')).toEqual({ status: 405, allow: 'POST' });
  for (const path of [
    'overview',
    'dashboard',
    'tasks',
    'tasks/42',
    'forms/meta',
    'forms',
    'admin/users',
    'admin/users/demo',
    'admin/settings',
  ]) {
    for (const method of ['GET', 'POST', 'PATCH', 'PUT', 'DELETE']) {
      expect(resolveBffTarget(`${origin}/api/bff/api/v1/sample/${path}`, method).status).toBe(404);
    }
  }
});

test.each([200, 400, 422, 429, 503])(
  'password change HTTP %i expires SID only on successful JSON',
  async (status) => {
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
  },
);

test('compares writes to the configured public origin, not the request authority', () => {
  const internalUrl = 'http://localhost:4100/api/bff/api/v1/auth/logout';
  expect(
    isBffOriginAllowed(new Request(internalUrl, { method: 'POST', headers: { origin } })),
  ).toBe(true);
  expect(
    isBffOriginAllowed(
      new Request(internalUrl, { method: 'POST', headers: { origin: 'http://localhost:4100' } }),
    ),
  ).toBe(false);
  expect(isBffOriginAllowed(new Request(internalUrl, { method: 'POST' }))).toBe(false);
});

test('upstream redirects are not followed or returned with Location', async () => {
  const upstream = vi
    .fn<(target: URL, init: RequestInit) => Promise<Response>>()
    .mockResolvedValueOnce(Response.json({ result: { accessToken: bearer }, expiresIn: 900 }))
    .mockResolvedValueOnce(
      new Response(null, { status: 302, headers: { location: 'https://not-myweb.invalid/' } }),
    )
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
  expect(next.headers.get('set-cookie')).toBe(
    '__Host-sid=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0',
  );
});

test.each(['store 503', 'network failure'])(
  'preserves SID during %s for both authorization and logout',
  async (failure) => {
    const upstream = vi.fn();
    if (failure === 'store 503')
      upstream.mockImplementation(() =>
        Promise.resolve(Response.json({ sensitive: sid }, { status: 503 })),
      );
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

test('bodyless DELETE reaches the authorized upstream without an adapter body stream', async () => {
  const upstream = vi
    .fn<(target: URL, init: RequestInit) => Promise<Response>>()
    .mockResolvedValueOnce(Response.json({ result: { accessToken: bearer } }))
    .mockResolvedValueOnce(Response.json({ result: { id: 42 } }))
    .mockResolvedValueOnce(Response.json({ result: { accessToken: bearer } }));
  vi.stubGlobal('fetch', upstream);
  const bodyless = new Request(`${dashboard}/42`, {
    method: 'DELETE',
    body: '',
    headers: { 'content-length': '0', cookie: `__Host-sid=${sid}` },
  });
  expect((await forwardBff(bodyless, bodyless)).status).toBe(200);
  expect(upstream.mock.calls[1]?.[1].body).toBeNull();
  const framed = new Request(`${dashboard}/42`, {
    method: 'DELETE',
    body: '{}',
    headers: {
      'content-length': '2',
      'content-type': 'application/json',
      cookie: `__Host-sid=${sid}`,
    },
  });
  expect((await forwardBff(framed, framed)).status).toBe(415);
  expect(upstream).toHaveBeenCalledTimes(3);
});

test('a rate-limited session probe preserves SID and Retry-After', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValue(new Response(null, { status: 429, headers: { 'Retry-After': '12' } })),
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
  expect(() =>
    readHopKey({ MYWEB_INTERNAL_HOP_KID: 'test', MYWEB_INTERNAL_HOP_SECRET: `${testKey}=` }),
  ).toThrow('Invalid Hop signing key');
});
