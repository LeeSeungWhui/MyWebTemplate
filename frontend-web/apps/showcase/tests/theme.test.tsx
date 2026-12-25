// @vitest-environment happy-dom
/**
 * 파일명: tests/theme.test.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 머리글 테마 전환의 문서 속성·쿠키 반영 검증
 */

import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { getByRole } from '../../../tools/testQueries.ts';
import { routeTree } from '../src/routeTree.gen.ts';

vi.mock('../src/styles/app.css?url', () => ({ default: 'data:text/css,' }));
vi.mock(import('@tanstack/react-start/server'), () => ({ getCookie: vi.fn() }));

let container: HTMLDivElement;
let root: Root;

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  const router = createRouter({ routeTree, history: createMemoryHistory({ initialEntries: ['/'] }) });
  await act(async () => {
    await router.load();
    root.render(<RouterProvider router={router} />);
  });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  document.documentElement.removeAttribute('data-theme');
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test.each([
  ['http://showcase.localhost/', ''],
  ['https://showcase.localhost/', '; Secure'],
])('applies the chosen theme to the document and a host cookie on %s', (url, secure) => {
  (window as unknown as { happyDOM: { setURL: (next: string) => void } }).happyDOM.setURL(url);
  const writeCookie = vi.spyOn(document, 'cookie', 'set');
  for (const [label, theme, cookie] of [
    ['다크', 'dark', 'mw-theme=dark; Path=/; SameSite=Lax; Max-Age=31536000'],
    ['라이트', 'light', 'mw-theme=light; Path=/; SameSite=Lax; Max-Age=31536000'],
    ['자동', null, 'mw-theme=; Path=/; SameSite=Lax; Max-Age=0'],
  ]) {
    const choice = getByRole(document.body, 'button', label ?? '');
    act(() => choice.click());
    expect(choice.getAttribute('aria-pressed')).toBe('true');
    expect(document.documentElement.getAttribute('data-theme')).toBe(theme);
    expect(writeCookie).toHaveBeenLastCalledWith(`${cookie}${secure}`);
  }
});
