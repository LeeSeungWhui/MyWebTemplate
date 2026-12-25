/**
 * 파일명: tests/serverBoundary.test.ts
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 서버 함수 경로 차단, 변경 요청의 CSRF 검사, 부팅 Origin 검사 검증
 */

import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { project } from '../../../project.ts';
import { isServerFunctionPath } from '../src/lib/reservedRoutes.ts';

vi.mock('@tanstack/react-start/server', () => ({ setResponseHeaders: vi.fn() }));

const ORIGIN = project.local.showcase;

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv('SHOWCASE_ORIGIN', ORIGIN);
  vi.stubEnv('APP_ENV', 'test');
  vi.stubEnv('VITE_LOCAL_SHOWCASE_ORIGIN', ORIGIN);
  vi.stubEnv('VITE_LIVE_SHOWCASE_ORIGIN', project.live.showcase);
  vi.stubGlobal('__MYWEB_SHOWCASE_ORIGIN__', ORIGIN);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

test.each([
  ['/_serverFn', true],
  ['/_serverFn/abc', true],
  ['/%5FserverFn/abc', true],
  ['/_serverFn%2Fabc', true],
  ['/_serverFnX', false],
  ['/sample/_serverFn', false],
  ['/%E0%A4%A', false],
  ['/', false],
])('treats %s as a reserved server function path: %s', (pathname, expected) => {
  expect(isServerFunctionPath(pathname)).toBe(expected);
});

test('refuses to boot with an origin that differs from the built one', async () => {
  vi.stubGlobal('__MYWEB_SHOWCASE_ORIGIN__', project.live.showcase);
  await expect(import('../src/server/origin.server.ts')).rejects.toThrow('must match the origin embedded');
});

test('boots with the built origin', async () => {
  await expect(import('../src/server/origin.server.ts')).resolves.toMatchObject({ SHOWCASE_ORIGIN: ORIGIN });
});

test('answers server function paths with 404 before the app sees them', async () => {
  const { default: plugin } = await import('../src/server/nitroBoundary.ts');
  const serve = vi.fn((_request: Request) => new Response('app'));
  const nitroApp = { fetch: serve as (request: Request) => Response | Promise<Response> };
  plugin(nitroApp as unknown as Parameters<typeof plugin>[0]);
  const blocked = await nitroApp.fetch(new Request(`${ORIGIN}/_serverFn/abc`));
  expect([blocked.status, blocked.headers.get('cache-control')]).toEqual([404, 'private, no-store']);
  expect(serve).not.toHaveBeenCalled();
  const passed = await nitroApp.fetch(new Request(`${ORIGIN}/sample`));
  expect(await passed.text()).toBe('app');
});

/** @description Start에 등록한 요청 미들웨어를 순서대로 실행 가능한 함수로 조회 */
const loadMiddleware = async () => {
  const { startInstance } = await import('../src/start.ts');
  const { requestMiddleware = [] } = await startInstance.getOptions();
  return requestMiddleware.map((middleware) => {
    const { server } = middleware.options as { server: (context: object) => unknown };
    return server;
  });
};

test.each([
  ['router', '/sample', 200],
  ['router', '/_serverFn/abc', 404],
  ['serverFn', '/sample', 404],
])('lets a %s request for %s end with status %i', async (handlerType, pathname, status) => {
  const [boundary] = await loadMiddleware();
  const response = (await boundary({ handlerType, pathname, next: () => new Response('app') })) as Response;
  expect(response.status).toBe(status);
});

test.each<[string, string, number]>([
  ['POST', 'https://attacker.example', 403],
  ['DELETE', 'https://attacker.example', 403],
  ['POST', ORIGIN, 200],
  ['GET', 'https://attacker.example', 200],
  ['HEAD', 'https://attacker.example', 200],
  ['OPTIONS', 'https://attacker.example', 200],
])('answers %s from %s with %i', async (method, origin, status) => {
  const [, csrf] = await loadMiddleware();
  const request = new Request(`${ORIGIN}/sample`, { method });
  request.headers.set('Origin', origin);
  const response = (await csrf({ request, handlerType: 'router', next: () => new Response('app') })) as Response;
  expect(response.status).toBe(status);
});
