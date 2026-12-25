/**
 * 파일명: tests/home.test.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 공개 홈 URL의 서버 렌더링과 키보드 본문 이동 스모크
 */

import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { getCookie } from '@tanstack/react-start/server';
import { renderToString } from 'react-dom/server';
import { beforeEach, expect, test, vi } from 'vitest';
import { project, validateProject } from '../../../project.ts';
import { GET_SESSION } from '../src/features/auth/authOperations.ts';
import { GET_PROFILE } from '../src/features/settings/profileOperations.ts';
import type { TaskList } from '../src/features/tasks/acceptTasks.ts';
import { GET_STATS, LIST_TASKS } from '../src/features/tasks/taskOperations.ts';
import type { ApiRouteContext } from '../src/lib/api/client.ts';
import { queryKey } from '../src/lib/api/queryKey.ts';

import { sanitizeInternalPath } from '../src/lib/reservedRoutes.ts';
import { resolveShowcaseUrl } from '../src/lib/showcaseUrl.ts';
import { getRouter } from '../src/router.tsx';

vi.mock(import('@tanstack/react-start'), async (importOriginal) => ({
  ...(await importOriginal()),
  getGlobalStartContext: () => undefined,
}));

vi.mock('../src/styles/app.css?url', () => ({ default: '/assets/test.css' }));
vi.mock(import('@tanstack/react-start/server'), async (importOriginal) => ({
  ...(await importOriginal()),
  getCookie: vi.fn(),
}));
let membership: 'guest' | 'member' | 'unavailable';

beforeEach(() => {
  vi.mocked(getCookie).mockReset();
  membership = 'guest';
});

/** @description 메모리 히스토리에서 공개 경로의 초기 SSR 문서 생성 */
async function renderPage(path: string, seedQueries?: (context: ApiRouteContext) => void): Promise<string> {
  const router = getRouter();
  router.options.context.apiClient = async (request) => {
    if (new URL(request.url).pathname !== '/api/bff/auth/session') throw new Error('Unexpected SSR request');
    return membership === 'unavailable'
      ? new Response(null, { status: 503 })
      : Response.json({ authenticated: membership === 'member' });
  };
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
  expect(html.match(/<h1\b[^>]*>([^<]+)<\/h1>/)?.[1]).toBe(project.name);
  expectLandmarks(html);
  expect(html).toContain('href="/login"');
  expect(html).toContain('href="/dashboard"');
  expect(html).toContain('게스트');
});

test.each([
  ['guest', '/login', '게스트'],
  ['member', '/dashboard', '로그인 상태'],
  ['unavailable', undefined, '현재 로그인 상태를 확인할 수 없습니다.'],
] as const)('keeps both home CTAs while highlighting the right action for %s', async (session, primary, status) => {
  membership = session;
  const html = await renderPage('/');
  const links = [...html.matchAll(/<a\b[^>]*href="(\/login|\/dashboard)"[^>]*>/g)];
  expect(links.map(([, href]) => href)).toEqual(['/login', '/dashboard']);
  expect(links.filter(([link]) => link.includes('bg-accent ')).map(([, href]) => href)).toEqual(
    primary ? [primary] : [],
  );
  expect(html).toContain(status);
  if (session === 'unavailable') expect(html).not.toContain('게스트');
});

test.each([true, false])('the landing page reuses a fresh membership result (%s)', async (cached) => {
  membership = cached ? 'guest' : 'member';
  const html = await renderPage('/', (context) => {
    context.queryClient.setQueryData(queryKey(GET_SESSION), cached);
  });
  expect(html).toContain(cached ? '로그인 상태' : '게스트');
});

test.each(['expired', 'invalidated', 'unavailable'])('the landing page refreshes %s membership data', async (kind) => {
  const html = await renderPage('/', ({ queryClient }) => {
    const membershipKey = queryKey(GET_SESSION);
    queryClient.setQueryData(membershipKey, kind === 'unavailable' ? null : true, {
      updatedAt: kind === 'expired' ? 1 : Date.now(),
    });
    if (kind === 'invalidated') void queryClient.invalidateQueries({ queryKey: membershipKey });
  });
  expect(html).toContain('게스트');
});

test('a protected entry never relies on fresh landing state if the session check is unavailable', async () => {
  membership = 'unavailable';
  const html = await renderPage('/dashboard', ({ queryClient }) => {
    queryClient.setQueryData(queryKey(GET_SESSION), true);
  });
  expectLandmarks(html);
  expect(html).toMatch(/<main\b[^>]*\bmax-w-shell\b/);
  expect(html).toContain('>작업 공간을 열 수 없습니다.</h1>');
  expect(html).toContain('>다시 시도</button>');
  expect(html).not.toContain('aria-label="작업 공간"');
});

test('a protected entry found to be a guest drops the previous account data and draws no workspace', async () => {
  let entered: ApiRouteContext | undefined;
  const html = await renderPage('/dashboard', (context) => {
    entered = context;
    context.queryClient.setQueryData(queryKey(GET_SESSION), true);
    context.queryClient.setQueryData(queryKey(GET_STATS), { result: { totalCount: 4 } });
    context.notificationStore.getState().notifyError({ code: 'TASK_500', message: '이전 계정의 알림' });
  });
  expect(html).not.toContain('작업 공간');
  expect(entered?.queryClient.getQueryData(queryKey(GET_STATS))).toBeUndefined();
  expect(entered?.queryClient.getQueryData(queryKey(GET_SESSION))).toBeUndefined();
  expect(entered?.notificationStore.getState().notificationList).toEqual([]);
});

test.each([
  ['', '프로필'],
  ['?tab=profile', '프로필'],
  ['?tab=notifications', '알림 설정'],
  ['?tab=security', '비밀번호 변경'],
])('marks only the normalized settings link current for %s', async (search, current) => {
  membership = 'member';
  const html = await renderPage(`/dashboard/settings${search}`, ({ queryClient }) => {
    queryClient.setQueryData(queryKey(GET_PROFILE), {
      status: true,
      message: '',
      result: {
        userId: 'member',
        userNm: '테스트',
        emailTxt: 'user@example.invalid',
        roleCd: 'user',
        emailNotifyYn: false,
        smsNotifyYn: false,
        pushNotifyYn: false,
      },
    });
  });
  expectLandmarks(html);
  expect(html).toMatch(/<main\b[^>]*\bmax-w-content\b/);
  const nav = html.match(/<nav\b[^>]*aria-label="설정 탭"[^>]*>([\s\S]*?)<\/nav>/)?.[1] ?? '';
  expect(nav.match(/<a\b/g)).toHaveLength(3);
  expect(Array.from(nav.matchAll(/<a\b[^>]*aria-current="page"[^>]*>([^<]+)<\/a>/g), ([, label]) => label)).toEqual([
    current,
  ]);
  expect(nav).not.toContain('role="tab"');
});

test.each([
  ['sort=task_amt_asc', ''],
  ['q=a&sort=task_amt_desc', '?q=a'],
  ['sort=task_nm_asc', ''],
  ['sort=task_nm_desc', ''],
  ['sort=insert_dt_asc', ''],
  ['sort=insert_dt_desc', ''],
  ['sort=unsupported', ''],
  ['sort=123', ''],
])('ignores sort in the task-list URL ?%s like 024', async (search, expectedQuery) => {
  membership = 'member';
  const requests: string[] = [];
  const html = await renderPage(`/dashboard/tasks?${search}`, (context) => {
    const sessionClient = context.apiClient;
    context.apiClient = async (request) => {
      const url = new URL(request.url);
      if (url.pathname === '/api/bff/auth/session') return sessionClient(request);
      requests.push(url.pathname + url.search);
      return Response.json({
        status: true,
        message: '',
        result: {
          taskList: [],
          listMetaObj: {
            page: 1,
            size: 20,
            q: url.searchParams.get('q') ?? '',
            taskSt: '',
            sort: 'insert_dt_desc',
            totalCount: 0,
          },
        },
      });
    };
  });
  expect(requests).toEqual([`/api/bff/api/v1/task${expectedQuery}`]);
  expectLandmarks(html);
  expect(html).toContain('업무 목록');
});

test.each(['/dashboard', '/dashboard/tasks'])('renders all five task status tones in %s', async (path) => {
  membership = 'member';
  const samples = [
    ['ready', '준비', 'neutral'],
    ['pending', '대기', 'warning'],
    ['running', '진행 중', 'info'],
    ['done', '완료', 'success'],
    ['failed', '실패', 'error'],
  ] as const;
  const title = '긴한글업무제목'.repeat(18);
  const list: TaskList = {
    status: true,
    message: '',
    result: {
      taskList: samples.map(([taskSt], index) => ({
        taskId: index + 1,
        taskNm: title,
        taskSt,
        taskDesc: '',
        taskAmt: '8354.678901',
        tagJson: [],
        insertDt: '2026-12-24T14:30:00.000+00:00',
        updateDt: '2026-12-24T14:30:00.000+00:00',
      })),
      listMetaObj: { page: 1, size: 5, sort: 'insert_dt_desc', q: '', taskSt: '', totalCount: 5 },
    },
  };
  const html = await renderPage(path, ({ queryClient }) => {
    queryClient.setQueryData(queryKey(LIST_TASKS, { query: { size: 5, sort: 'insert_dt_desc' } }), list);
    queryClient.setQueryData(queryKey(LIST_TASKS, { query: {} }), list);
    queryClient.setQueryData(queryKey(GET_STATS), {
      status: true,
      message: '',
      result: {
        totalCount: 5,
        totalTaskAmt: '12345.678901',
        taskStSummaryList: samples.map(([taskSt]) => ({ taskSt, taskCnt: 1, taskAmtSum: '0' })),
      },
    });
  });
  expectLandmarks(html);
  expect(html.match(/8,354\.678901/g)).toHaveLength(5);
  expect(html.match(/aria-label="작업 공간"/g)).toHaveLength(1);
  expect(html.match(/>로그아웃<\/button>/g)).toHaveLength(1);
  for (const [, label, tone] of samples) {
    expect(html).toMatch(new RegExp(`<span[^>]*data-tone="${tone}"[^>]*><span[^>]*></span>${label}</span>`));
  }
  if (path === '/dashboard') {
    expect(html).toContain('>12,345.678901</dd>');
    expect(html).toMatch(/진행 중<\/dt><dd[^>]*>1<\/dd>/);
    expect(html).toMatch(/완료<\/dt><dd[^>]*>1<\/dd>/);
  } else {
    expect(html).toMatch(
      new RegExp(
        `<button[^>]*aria-expanded="false"[^>]*aria-controls="task-details-1"[^>]*>(?:(?!</button>).)*>${title}</span></button>`,
      ),
    );
    expect(html).toMatch(/<div[^>]*id="task-details-1"[^>]*hidden/);
  }
});

test.each([
  [undefined, '자동', undefined],
  ['auto', '자동', undefined],
  ['dark', '다크', 'dark'],
  ['light', '라이트', 'light'],
])('renders exactly one pressed theme in the first HTML for cookie %s', async (cookie, label, theme) => {
  vi.mocked(getCookie).mockImplementation((name) => (name === 'mw-theme' ? cookie : undefined));
  const html = await renderPage('/');
  const buttons = Array.from(
    html.matchAll(/<button\b[^>]*aria-pressed="(true|false)"[^>]*>([^<]+)<\/button>/g),
    ([, pressed, text]) => [text, pressed],
  );
  expect(buttons).toEqual(['자동', '라이트', '다크'].map((text) => [text, String(text === label)]));
  if (theme === undefined) expect(html).not.toContain('data-theme=');
  else expect(html).toMatch(new RegExp(`<html\\b[^>]*data-theme="${theme}"`));
});

test.each(['https://a.invalid/', 'https://a.invalid ', 'https://a..invalid', 'https://a.localhost', project.live.core])(
  'rejects noncanonical or duplicate project origins: %s',
  (api) => {
    expect(() => validateProject({ ...project, live: { ...project.live, api } })).toThrow();
  },
);

test.each([undefined, ''])('keeps the consumer Showcase switch off for %s', (value) => {
  expect(resolveShowcaseUrl(value)).toBe('');
});

test.each([project.local.showcase, project.live.showcase])('keeps the exact approved Showcase origin %s', (value) =>
  expect(resolveShowcaseUrl(value)).toBe(value),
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

test('allows only registered protected return paths', () => {
  expect(sanitizeInternalPath('/dashboard/contacts')).toBe('/dashboard');
  expect(sanitizeInternalPath('/dashboard/tasks?page=2')).toBe('/dashboard/tasks?page=2');
});
