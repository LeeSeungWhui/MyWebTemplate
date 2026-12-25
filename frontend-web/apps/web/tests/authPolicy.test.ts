/**
 * 파일명: tests/authPolicy.test.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 인증 복귀 경로와 공개 테마 입력 범위 검사
 */

import { expect, test, vi } from 'vitest';
import { consumeResetLink } from '../src/features/auth/resetLink.ts';
import { sanitizeInternalPath } from '../src/lib/reservedRoutes.ts';
import { loginSearchSchema } from '../src/routes/login/-loader.ts';
import { parseTheme } from '../src/server/theme.server.ts';

test.each([
  'https://other.invalid/',
  '//other.invalid/',
  '/%2fexample.invalid',
  '/dashboard/../other',
  '/dashboard/tasks\\',
  '/dashboard/tasks#outside',
])('rejects unsafe return destination %s', (value) => {
  expect(sanitizeInternalPath(value)).toBe('/dashboard');
});

test('retains approved return path with encoded filter', () => {
  expect(sanitizeInternalPath('/dashboard/tasks?q=%ED%95%9C')).toBe('/dashboard/tasks?q=%ED%95%9C');
});

test('defaults to dashboard and preserves approved settings search', () => {
  expect(sanitizeInternalPath(undefined)).toBe('/dashboard');
  expect(sanitizeInternalPath('/dashboard/settings?tab=security')).toBe('/dashboard/settings?tab=security');
});

test.each([
  ['/reset-password?ref=email#token=mailed', 'mailed', '/reset-password?ref=email'],
  ['/reset-password#help&token=mailed', 'mailed', '/reset-password#help='],
  ['/reset-password?token=old#token=', '', '/reset-password?token=old'],
])('consumes and scrubs the reset fragment of %s', (path, expected, scrubbed) => {
  const history = { state: { key: 'same-entry' }, replaceState: vi.fn() };
  expect(consumeResetLink(new URL(path, 'https://web.localhost'), history)).toBe(expected);
  expect(history.replaceState).toHaveBeenCalledExactlyOnceWith(history.state, '', scrubbed);
});

test('a query token is not a reset credential', () => {
  const history = { state: null, replaceState: vi.fn() };
  const legacy = new URL('/reset-password?token=legacy#help', 'https://web.localhost');
  expect(consumeResetLink(legacy, history)).toBeNull();
  expect(history.replaceState).not.toHaveBeenCalled();
});

test('login reads only returnTo as the return address', () => {
  expect(loginSearchSchema.parse({ returnTo: '/dashboard/tasks', next: '/dashboard/settings' })).toEqual({
    returnTo: '/dashboard/tasks',
  });
  expect(loginSearchSchema.parse({ next: '/dashboard/settings' })).toEqual({});
});

test.each([
  [undefined, undefined],
  ['light', 'light'],
  ['dark', 'dark'],
  ['DARK', undefined],
  ['light;other=value', undefined],
])('normalizes SSR theme %s', (value, expected) => {
  expect(parseTheme(value)).toBe(expected);
});
