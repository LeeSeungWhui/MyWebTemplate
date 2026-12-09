/**
 * 파일명: tests/home.test.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 공개 홈 URL의 서버 렌더링과 키보드 본문 이동 스모크
 */

import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { getCookie } from '@tanstack/react-start/server';
import { renderToString } from 'react-dom/server';
import { beforeEach, expect, test, vi } from 'vitest';
import { type ApiRouteContext, readWebSession } from '../src/lib/api/client';
import {
  dataTemplateStatsApiV1DashboardStatsGetQueryKey,
  getMyProfileApiV1ProfileMeGetQueryKey,
} from '../src/lib/api/generated/@tanstack/react-query.gen';
import type { DashboardListResponse } from '../src/lib/api/generated/types.gen';
import { resolveShowcaseUrl } from '../src/lib/showcaseUrl';
import { getRouter } from '../src/router';
import { recentTaskOptions } from '../src/routes/_protected/dashboard/-loader';
import { taskListOptions } from '../src/routes/_protected/dashboard/tasks/-loader';

vi.mock(import('@tanstack/react-start'), async (importOriginal) => ({
  ...(await importOriginal()),
  getGlobalStartContext: () => undefined,
}));

vi.mock('../src/styles/app.css?url', () => ({ default: '/assets/test.css' }));
vi.mock(import('@tanstack/react-start/server'), async (importOriginal) => ({
  ...(await importOriginal()),
  getCookie: vi.fn(),
}));
vi.mock(import('../src/lib/api/client'), async (importOriginal) => ({
  ...(await importOriginal()),
  readWebSession: vi.fn(),
}));

beforeEach(() => {
  vi.mocked(getCookie).mockReset();
  vi.mocked(readWebSession).mockReset().mockResolvedValue('guest');
});

/** @description 메모리 히스토리에서 공개 경로의 초기 SSR 문서 생성 */
async function renderPage(
  path: string,
  seedQueries?: (context: ApiRouteContext) => void,
): Promise<string> {
  const router = getRouter();
  seedQueries?.(router.options.context);
  router.update({
    history: createMemoryHistory({ initialEntries: [path] }),
    context: router.options.context,
  });
  await router.load();
  return renderToString(<RouterProvider router={router} />);
}

/** @description 문서에 유일한 배너와 본문 바로가기 확인 */
function expectLandmarks(html: string): void {
  expect(html.match(/<header\b/g)).toHaveLength(1);
  expect(html.match(/href="#main-content"/g)).toHaveLength(1);
  expect(html.match(/<main\b[^>]*id="main-content"[^>]*tabindex="-1"/g)).toHaveLength(1);
}

test('renders the public home with a focusable skip destination', async () => {
  const html = await renderPage('/');
  expect(html).toMatch(/<h1\b[^>]*>MyWebTemplate<\/h1>/);
  expectLandmarks(html);
  expect(html).toContain('href="/login"');
  expect(html).toContain('href="/dashboard"');
  expect(html).toContain('게스트');
});

test.each([
  ['guest', '/login', '게스트'],
  ['member', '/dashboard', '로그인 상태'],
  ['unavailable', undefined, '현재 로그인 상태를 확인할 수 없습니다.'],
] as const)(
  'keeps both home CTAs while highlighting the right action for %s',
  async (session, primary, status) => {
    vi.mocked(readWebSession).mockResolvedValue(session);
    const html = await renderPage('/');
    const links = [...html.matchAll(/<a\b[^>]*href="(\/login|\/dashboard)"[^>]*>/g)];
    expect(links.map(([, href]) => href)).toEqual(['/login', '/dashboard']);
    expect(links.filter(([link]) => link.includes('bg-accent ')).map(([, href]) => href)).toEqual(
      primary ? [primary] : [],
    );
    expect(html).toContain(status);
    if (session === 'unavailable') expect(html).not.toContain('게스트');
  },
);

test('renders a single shell-aligned main when the protection check is unavailable', async () => {
  vi.mocked(readWebSession).mockResolvedValue('unavailable');
  const html = await renderPage('/dashboard');
  expectLandmarks(html);
  expect(html).toMatch(/<main\b[^>]*\bmax-w-shell\b/);
  expect(html).toContain('>작업 공간을 열 수 없습니다.</h1>');
  expect(html).toContain('>다시 시도</button>');
  expect(html).not.toContain('aria-label="작업 공간"');
});

test.each([
  ['', '프로필'],
  ['?tab=profile', '프로필'],
  ['?tab=notifications', '알림 설정'],
  ['?tab=security', '비밀번호 변경'],
])('marks only the normalized settings link current for %s', async (search, current) => {
  vi.mocked(readWebSession).mockResolvedValue('member');
  const html = await renderPage(`/dashboard/settings${search}`, ({ queryClient, apiClient }) => {
    queryClient.setQueryData(getMyProfileApiV1ProfileMeGetQueryKey({ client: apiClient }), {
      status: true,
      message: '',
      result: {
        userNo: 1,
        userId: 'member',
        userNm: '테스트',
        userEml: null,
        roleCd: null,
        notifyEmail: false,
        notifySms: false,
        notifyPush: false,
      },
    });
  });
  expectLandmarks(html);
  expect(html).toMatch(/<main\b[^>]*\bmax-w-content\b/);
  const nav = html.match(/<nav\b[^>]*aria-label="설정 탭"[^>]*>([\s\S]*?)<\/nav>/)?.[1] ?? '';
  expect(nav.match(/<a\b/g)).toHaveLength(3);
  expect(
    Array.from(
      nav.matchAll(/<a\b[^>]*aria-current="page"[^>]*>([^<]+)<\/a>/g),
      ([, label]) => label,
    ),
  ).toEqual([current]);
  expect(nav).not.toContain('role="tab"');
});

test.each(['/dashboard', '/dashboard/tasks'])(
  'renders all five task status tones in %s',
  async (path) => {
    vi.mocked(readWebSession).mockResolvedValue('member');
    const samples = [
      ['ready', '준비', 'neutral'],
      ['pending', '대기', 'warning'],
      ['running', '진행 중', 'info'],
      ['done', '완료', 'success'],
      ['failed', '실패', 'error'],
    ] as const;
    const title = '긴한글업무제목'.repeat(18);
    const list: DashboardListResponse = {
      status: true,
      message: '',
      count: 5,
      result: {
        dataTemplateList: samples.map(([status], index) => ({
          id: index + 1,
          title,
          status,
          description: '',
          amount: 0,
          tags: [],
          createdAt: null,
        })),
        listMetaObj: { page: 1, size: 5, sort: 'reg_dt_desc', q: '', status: '', totalCount: 5 },
      },
    };
    const html = await renderPage(path, ({ queryClient, apiClient }) => {
      queryClient.setQueryData(recentTaskOptions(apiClient).queryKey, list);
      queryClient.setQueryData(taskListOptions(apiClient, {}).queryKey, list);
      queryClient.setQueryData(
        dataTemplateStatsApiV1DashboardStatsGetQueryKey({ client: apiClient }),
        {
          status: true,
          message: '',
          result: { totalCount: 5, totalAmount: 12_345.678901, statusSummaryList: [] },
        },
      );
    });
    expectLandmarks(html);
    for (const [, label, tone] of samples) {
      expect(html).toMatch(
        new RegExp(`<span data-tone="${tone}"[^>]*><span[^>]*></span>${label}</span>`),
      );
    }
    if (path === '/dashboard') {
      expect(html).toContain('>12,345.678901</dd>');
    } else {
      expect(html).toMatch(
        new RegExp(
          `<button[^>]*aria-expanded="false"[^>]*aria-controls="task-details-1"[^>]*>${title}</button>`,
        ),
      );
      expect(html).toMatch(/<div[^>]*id="task-details-1"[^>]*hidden/);
    }
  },
);

test.each([
  [undefined, '자동', undefined],
  ['auto', '자동', undefined],
  ['dark', '다크', 'dark'],
  ['light', '라이트', 'light'],
])(
  'renders exactly one pressed theme in the first HTML for cookie %s',
  async (cookie, label, theme) => {
    vi.mocked(getCookie).mockImplementation((name) => (name === 'mw-theme' ? cookie : undefined));
    const html = await renderPage('/');
    const buttons = Array.from(
      html.matchAll(/<button\b[^>]*aria-pressed="(true|false)"[^>]*>([^<]+)<\/button>/g),
      ([, pressed, text]) => [text, pressed],
    );
    expect(buttons).toEqual(
      ['자동', '라이트', '다크'].map((text) => [text, String(text === label)]),
    );
    if (theme === undefined) expect(html).not.toContain('data-theme=');
    else expect(html).toMatch(new RegExp(`<html\\b[^>]*data-theme="${theme}"`));
  },
);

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
  const html = await renderPage(path);
  expect(html).toContain(`>${heading}</h1>`);
  expectLandmarks(html);
  expect(html).toContain(label);
});
