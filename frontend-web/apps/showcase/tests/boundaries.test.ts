/**
 * 파일명: tests/boundaries.test.ts
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: Showcase 보안 설정과 테마의 실패 경계
 */

import { beforeEach, expect, test, vi } from 'vitest';
import { project } from '../../../project.ts';
import { formValidation } from '../src/features/sample/formValidation.ts';
import { resolveShowcaseOrigin as resolveOrigin } from '../src/lib/showcaseOrigins.ts';
import { setSecurityHeaders } from '../src/server/securityHeaders.server.ts';
import { parseTheme } from '../src/server/theme.server.ts';

const LOCAL_SHOWCASE = project.local.showcase;
const LIVE_SHOWCASE = project.live.showcase;
/** @description 프로젝트가 허용하는 주소로 빌드·서버 공통 검증 실행 */
const resolveShowcaseOrigin = (origin: string | undefined, env: string | undefined) =>
  resolveOrigin(origin, env, { local: LOCAL_SHOWCASE, live: LIVE_SHOWCASE });
const observe = vi.hoisted(() => ({ setResponseHeaders: vi.fn() }));
vi.mock('@tanstack/react-start/server', () => observe);
vi.mock('../src/server/origin.server', () => ({
  SHOWCASE_ORIGIN: 'http://showcase.localhost:4110',
}));

beforeEach(() => observe.setResponseHeaders.mockClear());

test.each(['dev', 'test', 'prod'])('exact local fixture origin in %s', (environment) => {
  expect(resolveShowcaseOrigin(LOCAL_SHOWCASE, environment)).toBe(LOCAL_SHOWCASE);
});

test.each([
  undefined,
  '',
  'https://web.localhost:4443',
  'http://showcase.localhost:4110/',
  'https://showcase.hwiserver.duckdns.org.example.invalid',
  'https://user:pw@showcase.hwiserver.duckdns.org',
])('rejects wrong production origin %s', (origin) => {
  expect(() => resolveShowcaseOrigin(origin, 'prod')).toThrow('SHOWCASE_ORIGIN');
});

test('accepts the configured live origin only in prod', () => {
  expect(resolveShowcaseOrigin(LIVE_SHOWCASE, 'prod')).toBe(LIVE_SHOWCASE);
  expect(() => resolveShowcaseOrigin(LIVE_SHOWCASE, 'test')).toThrow('SHOWCASE_ORIGIN');
});

test.each([undefined, '', 'production', 'development', 'Prod'])('rejects unknown APP_ENV %s', (environment) => {
  expect(() => resolveShowcaseOrigin(LOCAL_SHOWCASE, environment)).toThrow('APP_ENV');
});

test.each(['dev', 'test'])('requires an explicit build origin in %s', (environment) => {
  expect(() => resolveShowcaseOrigin(undefined, environment)).toThrow('SHOWCASE_ORIGIN');
});

test('uses independent response nonces and denies inline styles and remote workers', () => {
  const first = setSecurityHeaders();
  const second = setSecurityHeaders();
  expect(first).not.toBe(second);
  for (const [index, nonce] of [first, second].entries()) {
    const headers: Headers = observe.setResponseHeaders.mock.calls[index][0];
    const policy = headers.get('content-security-policy');
    expect(policy).toContain(`script-src 'self' 'nonce-${nonce}'`);
    expect(policy).toContain("style-src 'self'; style-src-attr 'none'; worker-src 'self'");
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).not.toMatch(/unsafe-inline|blob:/);
    expect(headers.get('cache-control')).toBe('private, no-store');
    expect(headers.get('strict-transport-security')).toBeNull();
  }
});

test.each([
  ['light', 'light'],
  ['dark', 'dark'],
  ['', undefined],
  ['DARK', undefined],
  ['dark; Domain=example.invalid', undefined],
  [undefined, undefined],
])('renders only valid theme cookie %s', (input, expected) => {
  expect(parseTheme(input)).toBe(expected);
});

test('explains a rule without its own message in Korean', () => {
  const parsed = formValidation.safeParse({
    team: '기획',
    priority: 'someday',
    date: '2026-12-12',
    time: '09:00',
    isReminder: false,
    note: '메모',
  });
  expect(parsed.error?.issues.map(({ path }) => path)).toEqual([['priority']]);
  expect(parsed.error?.issues[0].message).toMatch(/[가-힣]/);
});
