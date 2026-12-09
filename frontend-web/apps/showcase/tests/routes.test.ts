/**
 * 파일명: tests/routes.test.ts
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 생성된 라우트에서 아홉 화면의 초기 SSR 콘텐츠 검증
 */

import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { expect, test, vi } from 'vitest';
import { routeTree } from '../src/routeTree.gen';

vi.mock('../src/styles/app.css?url', () => ({ default: '/assets/test.css' }));
vi.mock('../src/lib/theme', () => ({ readInitialTheme: () => undefined }));

test.each([
  ['/', '데모 둘러보기'],
  ['/sample', '업무 화면 샘플'],
  ['/sample/dashboard', '업무 대시보드'],
  ['/sample/crud', '프로젝트 브리프 정리'],
  ['/sample/form', '업무 신청 폼'],
  ['/sample/admin', '윤바다'],
  ['/sample/portfolio', '리포트 제안서'],
  ['/portfolio', 'Weekly Pulse'],
  ['/component', '컴포넌트 카탈로그'],
])('renders real fixture content for %s', async (path, marker) => {
  const history = createMemoryHistory({ initialEntries: [path] });
  const router = createRouter({ routeTree, history });
  await router.load();
  expect(renderToString(createElement(RouterProvider, { router }))).toContain(marker);
});
