/**
 * 파일명: tests/routes.test.ts
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 생성된 라우트에서 아홉 화면의 초기 SSR 콘텐츠 검증
 */

import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router';
import { getCookie } from '@tanstack/react-start/server';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { beforeEach, expect, test, vi } from 'vitest';
import { project } from '../../../project.ts';
import { routeTree } from '../src/routeTree.gen.ts';

vi.mock('../src/styles/app.css?url', () => ({ default: '/assets/test.css' }));
vi.mock(import('@tanstack/react-start/server'), () => ({ getCookie: vi.fn() }));

beforeEach(() => {
  vi.mocked(getCookie).mockReset();
});

/** @description 실제 Showcase 라우트 트리로 초기 SSR 문서 생성 */
async function renderPage(path: string): Promise<string> {
  const history = createMemoryHistory({ initialEntries: [path] });
  const router = createRouter({ routeTree, history });
  await router.load();
  return renderToString(createElement(RouterProvider, { router }));
}

/** @description 본문과 독립된 Showcase 문서 헤더 조회 */
function headerOf(html: string): string {
  const header = html.match(/<header\b[^>]*>[\s\S]*?<\/header>/)?.[0];
  if (!header) throw new Error('Missing Showcase header');
  return header;
}

/** @description 문서 내 단일 데모 본문 영역 조회 */
function mainOf(html: string): string {
  const main = html.match(/<main\b[^>]*>[\s\S]*?<\/main>/)?.[0];
  if (!main) throw new Error('Missing Showcase main');
  return main;
}

test.each([
  ['/', '데모 둘러보기', `${project.name} Showcase`],
  ['/sample', '업무 화면 샘플', '샘플'],
  ['/sample/dashboard', '업무 대시보드', '샘플'],
  ['/sample/crud', '프로젝트 브리프 정리', '샘플'],
  ['/sample/form', '업무 신청 폼', '샘플'],
  ['/sample/admin', '윤바다', '샘플'],
  ['/sample/portfolio', '리포트 제안서', '샘플'],
  ['/portfolio', 'Weekly Pulse', '포트폴리오'],
  ['/component', '컴포넌트 카탈로그', '컴포넌트'],
])('renders real fixture content and the correct current link for %s', async (path, marker, label) => {
  const html = await renderPage(path);
  expect(html).toContain(marker);
  expect(headerOf(html)).toContain(`href="${project.local.core}"`);
  expect(html.match(/<header\b/g) ?? []).toHaveLength(1);
  expect(html.match(/<main\b/g) ?? []).toHaveLength(1);
  expect(html.match(/href="#main-content"/g) ?? []).toHaveLength(1);
  expect(mainOf(html)).toMatch(/<main\b[^>]*id="main-content"[^>]*>/);
  const current = [...headerOf(html).matchAll(/<a\b[^>]*aria-current="page"[^>]*>([^<]+)<\/a>/g)];
  expect(current.map(([, text]) => text)).toEqual([label]);
  if (path !== '/') {
    expect(current[0][0]).toContain('aria-[current=page]:font-semibold');
    expect(current[0][0]).toContain('aria-[current=page]:text-accent');
  }
});

test('home separates the five numbered samples from its reference destinations', async () => {
  const main = mainOf(await renderPage('/'));
  expect(main).toContain('샘플 화면');
  expect(main).toContain('참고 자료');
  expect([...main.matchAll(/<a\b[^>]*href="([^"]+)"/g)].map(([, href]) => href)).toEqual([
    '/sample',
    '/sample/dashboard',
    '/sample/crud',
    '/sample/form',
    '/sample/admin',
    '/sample/portfolio',
    '/component',
    '/portfolio',
  ]);
  expect(
    Array.from(main.matchAll(/<span\b[^>]*aria-hidden="true"[^>]*>(0[1-5])<\/span>/g), ([, number]) => number),
  ).toEqual(['01', '02', '03', '04', '05']);
  expect(main).toMatch(/href="\/sample"[^>]*>전체 보기 →<\/a>/);
  // The visible link text is its whole accessible name; the description stays outside the link.
  expect(main).toMatch(/<a\b[^>]*href="\/component"[^>]*>컴포넌트 카탈로그<\/a>/);
  expect(main).toMatch(/<a\b[^>]*href="\/portfolio"[^>]*>포트폴리오 사례<\/a>/);
});

test('portfolio case links open their samples separately from the proposal preview', async () => {
  const main = mainOf(await renderPage('/portfolio'));
  expect([...main.matchAll(/<a\b[^>]*href="([^"]+)"/g)].map(([, href]) => href)).toEqual([
    '/sample/dashboard',
    '/sample/crud',
    '/sample/admin',
    '/sample/portfolio',
  ]);
  expect(main).toMatch(/href="\/sample\/portfolio"[^>]*>제안서 미리보기<\/a>/);
});

test.each([
  [undefined, '자동', undefined],
  ['auto', '자동', undefined],
  ['dark', '다크', 'dark'],
  ['light', '라이트', 'light'],
])('renders exactly one pressed theme for cookie %s', async (cookie, label, theme) => {
  vi.mocked(getCookie).mockImplementation((name) => (name === 'mw-theme' ? cookie : undefined));
  const html = await renderPage('/');
  const buttons = Array.from(
    headerOf(html).matchAll(/<button\b[^>]*aria-pressed="(true|false)"[^>]*>([^<]+)<\/button>/g),
    ([, pressed, text]) => [text, pressed],
  );
  expect(buttons).toEqual(['자동', '라이트', '다크'].map((text) => [text, String(text === label)]));
  if (theme === undefined) expect(html).not.toContain('data-theme=');
  else expect(html).toMatch(new RegExp(`<html\\b[^>]*data-theme="${theme}"`));
});
