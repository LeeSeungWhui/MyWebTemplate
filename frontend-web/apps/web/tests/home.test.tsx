/**
 * 파일명: tests/home.test.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 공개 홈 URL의 서버 렌더링과 키보드 본문 이동 스모크
 */

import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { renderToString } from 'react-dom/server';
import { expect, test, vi } from 'vitest';
import { resolveShowcaseUrl } from '../src/lib/showcaseUrl';
import { getRouter } from '../src/router';

vi.mock(import('@tanstack/react-start'), async (importOriginal) => ({
  ...(await importOriginal()),
  getGlobalStartContext: () => undefined,
}));

vi.mock('../src/styles/app.css?url', () => ({ default: '/assets/test.css' }));
vi.mock(import('../src/lib/theme'), async (importOriginal) => ({
  ...(await importOriginal()),
  readInitialTheme: () => 'dark' as const,
}));
vi.mock(import('../src/lib/api/client'), async (importOriginal) => ({
  ...(await importOriginal()),
  readWebSession: vi.fn().mockResolvedValue('guest'),
}));

test('renders the public home with a focusable skip destination', async () => {
  const router = getRouter();
  router.update({
    history: createMemoryHistory({ initialEntries: ['/'] }),
    context: router.options.context,
  });
  await router.load();

  const html = renderToString(<RouterProvider router={router} />);
  expect(html).toMatch(/<h1\b[^>]*>MyWebTemplate<\/h1>/);
  expect(html).toContain('href="#main-content"');
  expect(html).toContain('href="/login"');
  expect(html).toContain('href="/dashboard"');
  expect(html).toMatch(/<main\b[^>]*id="main-content"[^>]*tabindex="-1"/);
  expect(html).toContain('data-theme="dark"');
  expect(html).toContain('게스트');
});

test.each([undefined, ''])('keeps the consumer Showcase switch off for %s', (value) => {
  expect(resolveShowcaseUrl(value)).toBe('');
});

test.each(['http://showcase.localhost:4110', 'https://showcase.hwiserver.duckdns.org'])(
  'keeps the exact approved Showcase origin %s',
  (value) => expect(resolveShowcaseUrl(value)).toBe(value),
);

test.each([
  ' ',
  'http://showcase.localhost:4110/',
  'http://showcase.localhost:4110/sample',
  'http://showcase.localhost:4110?return=1',
  'http://showcase.localhost:4110#component',
  'http://showcase.localhost:4111',
  'https://showcase.hwiserver.duckdns.org.evil.invalid',
  'https://name@showcase.hwiserver.duckdns.org',
  'http://showcase.hwiserver.duckdns.org',
])('rejects bad Showcase build input %s', (value) => {
  expect(() => resolveShowcaseUrl(value)).toThrow('VITE_SHOWCASE_URL');
});

test.each([
  ['/login', '로그인', '이메일'],
  ['/signup', '회원가입', '이름'],
  ['/forgot-password', '비밀번호를 잊으셨나요?', '이메일'],
  ['/reset-password', '비밀번호 재설정', '새 링크 요청'],
])('server renders the public auth page %s', async (path, heading, label) => {
  const router = getRouter();
  router.update({
    history: createMemoryHistory({ initialEntries: [path] }),
    context: router.options.context,
  });
  await router.load();
  const html = renderToString(<RouterProvider router={router} />);
  expect(html).toContain(`>${heading}</h1>`);
  expect(html).toContain(label);
});
