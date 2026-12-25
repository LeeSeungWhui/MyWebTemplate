// @vitest-environment happy-dom
/**
 * 파일명: tests/errorDisplay.test.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 실제 라우터에서 작업마다 오류를 한 곳에서만 알리는지 검증
 */

import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { getByLabel, getByRole, queryAllByRole } from '../../../tools/testQueries.ts';
import * as authOperations from '../src/features/auth/authOperations.ts';
import * as profileOperations from '../src/features/settings/profileOperations.ts';
import * as taskOperations from '../src/features/tasks/taskOperations.ts';
import { queryKey } from '../src/lib/api/queryKey.ts';
import { getRouter } from '../src/router.tsx';

vi.mock('../src/styles/app.css?url', () => ({ default: 'data:text/css,' }));
vi.mock(import('@tanstack/react-start/server'), async (importOriginal) => ({
  ...(await importOriginal()),
  getCookie: () => undefined,
}));

const { GET_SESSION, LOGIN, LOGOUT, SIGNUP, REQUEST_RESET, COMPLETE_RESET, CHANGE_PASSWORD, REVOKE_ALL } =
  authOperations;
const { GET_PROFILE, UPDATE_PROFILE } = profileOperations;
const { LIST_TASKS, GET_STATS, GET_TASK, CREATE_TASK, UPDATE_TASK, DELETE_TASK } = taskOperations;
const REQUEST_ID = '2e4a7d7e-0f0b-4a5e-9b7c-8d9e0f1a2b3c';
const TRANSPORT_MESSAGE = '서비스에 일시적으로 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.';
const task = {
  taskId: 1,
  taskNm: '기존 업무',
  taskDesc: '설명',
  taskSt: 'ready',
  taskAmt: '5',
  tagJson: [],
  insertDt: '2026-12-24T14:30:00.000+00:00',
  updateDt: '2026-12-24T14:30:00.000+00:00',
};
const profile = {
  userId: 'member',
  userNm: '테스트',
  emailTxt: 'user@example.invalid',
  roleCd: 'user',
  emailNotifyYn: false,
  smsNotifyYn: false,
  pushNotifyYn: false,
};

let root: Root;
let router: ReturnType<typeof getRouter>;
/** 실패시킬 작업의 '방식 경로'와 응답 */
let failureMap: Map<string, () => Response | Promise<Response>>;
let requestList: string[];
/** 서버에 남아 있는 업무 */
let storedTaskList: (typeof task)[];
let isMember: boolean;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  failureMap = new Map();
  requestList = [];
  storedTaskList = [task];
  isMember = true;
  window.history.replaceState(null, '', '/');
  root = createRoot(document);
});

afterEach(() => {
  act(() => root.unmount());
  document.replaceChildren(document.implementation.createHTMLDocument().documentElement);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** @description 서버가 승인한 오류 봉투 */
const envelope = (status = 409, code = 'FIXTURE_409', message = '서버가 보낸 문구', requestId = REQUEST_ID): Response =>
  Response.json({ status: false, code, message, requestId }, { status, headers: { 'retry-after': '7' } });

/** @description 업무 1번을 대상으로 한 작업의 요청 */
const requestOf = ({ method, path }: { method: string; path: string }): string =>
  `${method} ${path.replace('{taskId}', '1')}`;

/** @description 실패로 지정하지 않은 요청에 정상 응답을 돌려주는 BFF 대역 */
const reply = async (request: Request): Promise<Response> => {
  const { pathname, searchParams } = new URL(request.url);
  const path = pathname.replace(/^\/api\/bff/, '');
  requestList.push(`${request.method} ${path}`);
  const failure = failureMap.get(`${request.method} ${path}`);
  if (failure) return failure();
  if (path === GET_SESSION.path) return Response.json({ authenticated: isMember });
  const success = (result: object, status = 200) => Response.json({ status: true, message: '', result }, { status });
  if (path === GET_STATS.path) return success({ totalCount: 1, totalTaskAmt: '5', taskStSummaryList: [] });
  if (path === '/api/v1/task/1') return success(task);
  if (path === GET_PROFILE.path) return success(profile);
  if (path === LIST_TASKS.path && request.method === 'GET')
    return success({
      taskList: storedTaskList,
      listMetaObj: {
        page: 1,
        size: Number(searchParams.get('size') ?? 20),
        sort: 'insert_dt_desc',
        q: '',
        taskSt: '',
        totalCount: storedTaskList.length,
      },
    });
  throw new Error(`Unexpected request: ${request.method} ${path}`);
};

/** @description 라우터와 조회의 후속 렌더링을 반영하며 조건이 맞을 때까지 대기 */
const settle = (check: () => void): Promise<void> =>
  vi.waitFor(async () => {
    await act(() => new Promise((resolve) => setTimeout(resolve)));
    check();
  });

/** @description 실제 라우트 트리로 한 경로를 열고 로더가 끝날 때까지 대기 */
const openPage = async (path: string): Promise<void> => {
  router = getRouter();
  router.options.context.apiClient = reply;
  router.update({ history: createMemoryHistory({ initialEntries: [path] }), context: router.options.context });
  act(() => root.render(<RouterProvider router={router} />));
  await settle(() => expect(document.querySelector('main h1')).not.toBeNull());
};

const button = (name: string): HTMLButtonElement => {
  // An open dialog is rendered after the page behind it.
  const last = queryAllByRole<HTMLButtonElement>(document, 'button', name).at(-1);
  if (!last) throw new Error(`Missing button: ${name}`);
  return last;
};
const click = (name: string) => act(async () => button(name).click());
const fill = (label: string, value: string) =>
  act(async () => {
    const control = getByLabel(document, label);
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(control), 'value')?.set?.call(control, value);
    control.dispatchEvent(new InputEvent('input', { bubbles: true, data: value }));
  });
const alarmList = () => [
  ...document.querySelectorAll<HTMLElement>('[data-toast-surface]:not([data-position="inline"]) [role="status"]'),
];
const inlineList = () => [...document.querySelectorAll<HTMLElement>('[role="alert"]')];
/** 제출 버튼 이름으로 찾는 폼 */
const formOf = (name: string) => () => getByRole<HTMLButtonElement>(document, 'button', name).form;
/** 제목으로 찾는 열린 대화상자 */
const dialogOf = (name: string) => () => getByRole(document, 'dialog', name);
/** 업무 제목 버튼이 펼치는 상세 영역 */
const taskDetails = () => document.getElementById(button('기존 업무').getAttribute('aria-controls') ?? '');

/** 작업별 오류 표시 표의 한 행 */
interface DisplayRow {
  /** 작업 상수 이름과 부른 화면 */
  name: string;
  /** 여는 경로 */
  path: string;
  /** 실패시킬 작업 */
  operation: { method: string; path: string };
  /** 요청을 보내는 조작 */
  send: () => Promise<unknown>;
  /** 화면 표시일 때 안내가 있어야 하는 영역. 없으면 중앙 알람 */
  inline?: () => Element | null;
  /** 로그인하지 않은 상태에서 여는지 여부 */
  guest?: boolean;
}

const displayRowList: DisplayRow[] = [
  { name: 'LIST_TASKS', path: '/dashboard', operation: LIST_TASKS, send: () => click('새로고침') },
  { name: 'GET_STATS', path: '/dashboard', operation: GET_STATS, send: () => click('새로고침') },
  {
    name: 'GET_PROFILE',
    path: '/dashboard/settings',
    operation: GET_PROFILE,
    send: () =>
      act(() => router.options.context.queryClient.invalidateQueries({ queryKey: queryKey(GET_PROFILE), exact: true })),
  },
  {
    name: 'DELETE_TASK',
    path: '/dashboard/tasks',
    operation: DELETE_TASK,
    send: async () => {
      await click('기존 업무 삭제');
      await click('업무 삭제 확인');
    },
  },
  {
    name: 'UPDATE_PROFILE',
    path: '/dashboard/settings',
    operation: UPDATE_PROFILE,
    send: async () => {
      await fill('이름', '새 이름');
      await click('프로필 저장');
    },
  },
  { name: 'landing LOGOUT', path: '/', operation: LOGOUT, send: () => click('로그아웃') },
  {
    name: 'LOGIN',
    path: '/login',
    guest: true,
    operation: LOGIN,
    inline: formOf('로그인'),
    send: async () => {
      await fill('이메일', 'user@example.com');
      await fill('비밀번호', 'password1');
      await click('로그인');
    },
  },
  {
    name: 'SIGNUP',
    path: '/signup',
    guest: true,
    operation: SIGNUP,
    inline: formOf('가입하기'),
    send: async () => {
      await fill('이름', '테스트');
      await fill('이메일', 'user@example.com');
      await fill('비밀번호', 'password1');
      await click('가입하기');
    },
  },
  {
    name: 'REQUEST_RESET',
    path: '/forgot-password',
    guest: true,
    operation: REQUEST_RESET,
    inline: formOf('재설정 요청'),
    send: async () => {
      await fill('이메일', 'user@example.com');
      await click('재설정 요청');
    },
  },
  {
    name: 'COMPLETE_RESET',
    path: '/reset-password',
    guest: true,
    operation: COMPLETE_RESET,
    inline: () => document.querySelector('main'),
    send: async () => {
      await fill('새 비밀번호', 'password1');
      await click('비밀번호 변경');
    },
  },
  {
    name: 'CHANGE_PASSWORD',
    path: '/dashboard/settings?tab=security',
    operation: CHANGE_PASSWORD,
    inline: formOf('비밀번호 변경'),
    send: async () => {
      await fill('현재 비밀번호', 'old-password');
      await fill('새 비밀번호', 'new-password');
      await fill('새 비밀번호 확인', 'new-password');
      await click('비밀번호 변경');
    },
  },
  {
    name: 'REVOKE_ALL',
    path: '/dashboard/settings?tab=security',
    operation: REVOKE_ALL,
    inline: () => getByRole(document, 'region', '세션 관리'),
    send: async () => {
      await click('모든 기기 로그아웃');
      await click('모두 로그아웃');
    },
  },
  {
    name: 'CREATE_TASK',
    path: '/dashboard/tasks',
    operation: CREATE_TASK,
    inline: dialogOf('업무 추가'),
    send: async () => {
      await click('업무 추가');
      await fill('제목', '새 업무');
      await click('업무 저장');
    },
  },
  {
    name: 'UPDATE_TASK',
    path: '/dashboard/tasks',
    operation: UPDATE_TASK,
    inline: dialogOf('업무 수정'),
    send: async () => {
      await click('기존 업무 수정');
      await settle(() => getByLabel(document, '제목'));
      await fill('제목', '바뀐 업무');
      await click('업무 저장');
    },
  },
  {
    name: 'GET_TASK in the editor',
    path: '/dashboard/tasks',
    operation: GET_TASK,
    inline: dialogOf('업무 수정'),
    send: () => click('기존 업무 수정'),
  },
  {
    name: 'GET_TASK in the row',
    path: '/dashboard/tasks',
    operation: GET_TASK,
    inline: taskDetails,
    send: () => click('기존 업무'),
  },
  {
    name: 'menu LOGOUT in the sidebar',
    path: '/dashboard/tasks',
    operation: LOGOUT,
    inline: () => document.querySelector('aside'),
    send: () => click('로그아웃'),
  },
  {
    name: 'menu LOGOUT in the drawer',
    path: '/dashboard/tasks',
    operation: LOGOUT,
    inline: dialogOf('작업 공간'),
    send: async () => {
      await click('메뉴');
      await click('로그아웃');
    },
  },
];

const failureKindList = [
  ['a server envelope', () => envelope(), `서버가 보낸 문구\n오류 코드 FIXTURE_409 · 요청 ID ${REQUEST_ID}`],
  [
    'a gateway envelope',
    () =>
      Response.json(
        { status: false, code: 'BFF_503', message: '서비스에 일시적으로 연결할 수 없습니다.', requestId: null },
        { status: 503 },
      ),
    '서비스에 일시적으로 연결할 수 없습니다.',
  ],
  ['no response', () => Promise.reject(new TypeError('PRIVATE_FIXTURE_BODY')), TRANSPORT_MESSAGE],
] as const;

test.each(displayRowList.flatMap((row) => failureKindList.map((kind) => [row.name, kind[0], row, kind] as const)))(
  '%s shows %s in exactly one place',
  async (_name, _kind, { path, operation, send, inline, guest = false }, [, failure, text]) => {
    isMember = !guest;
    if (path === '/reset-password') window.history.replaceState(null, '', `/reset-password#token=${'t'.repeat(43)}`);
    await openPage(path);
    failureMap.set(requestOf(operation), failure);
    await send();
    await settle(() => expect(document.body.textContent).toContain(text.split('\n')[0]));
    const shown = [...alarmList(), ...inlineList()].filter((element) => element.textContent === text);
    expect(shown).toHaveLength(1);
    expect(alarmList()).toHaveLength(inline ? 0 : 1);
    if (inline) expect(inline()?.contains(shown[0])).toBe(true);
    expect(document.body.textContent).not.toContain('PRIVATE_FIXTURE_BODY');
  },
);

test('the display table covers every registered operation', () => {
  // The landing session check shows a status instead of an error and has its own test.
  const covered = new Set([GET_SESSION, ...displayRowList.map(({ operation }) => operation)]);
  const registered = [authOperations, profileOperations, taskOperations].flatMap((file) => Object.values(file));
  expect(registered).toHaveLength(16);
  expect(covered).toEqual(new Set(registered));
});

test('the landing session check shows only its own retry state', async () => {
  await openPage('/');
  const { queryClient } = router.options.context;
  expect(document.querySelector('main')?.textContent).toContain('로그인 상태');
  const expectUnknown = () => {
    expect(document.querySelector('main')?.textContent).toContain('현재 로그인 상태를 확인할 수 없습니다.');
    expect(document.body.textContent).not.toContain('서버가 보낸 문구');
    expect(alarmList()).toHaveLength(0);
  };
  failureMap.set(requestOf(GET_SESSION), envelope);
  await act(() => queryClient.refetchQueries({ queryKey: queryKey(GET_SESSION), exact: true }));
  await settle(expectUnknown);
  requestList = [];
  await click('다시 확인');
  await settle(() => expect(queryClient.isFetching()).toBe(0));
  expect(requestList).toEqual([requestOf(GET_SESSION)]);
  expectUnknown();
});

test('a failed refetch of a cached task is shown once, in the editor that covers its row', async () => {
  await openPage('/dashboard/tasks');
  await click('기존 업무');
  await settle(() => expect(taskDetails()?.textContent).toContain('금액: '));
  const text = `서버가 보낸 문구\n오류 코드 FIXTURE_409 · 요청 ID ${REQUEST_ID}`;
  await router.options.context.queryClient.invalidateQueries({ queryKey: queryKey(GET_TASK), refetchType: 'none' });
  failureMap.set(requestOf(GET_TASK), envelope);
  await click('기존 업무 수정');
  await settle(() => expect(inlineList().map(({ textContent }) => textContent)).toEqual([text]));
  const dialog = document.querySelector('dialog[open]');
  expect(dialog?.contains(inlineList()[0])).toBe(true);
  failureMap.set(requestOf(UPDATE_TASK), () => envelope(409, 'SAVE_409', '저장 실패'));
  await fill('제목', '바꾼 제목');
  await click('업무 저장');
  await settle(() =>
    expect(inlineList().map(({ textContent }) => textContent)).toEqual([text, expect.stringMatching(/^저장 실패\n/)]),
  );
  await click('취소');
  await settle(() => expect(document.querySelector('dialog[open]')).toBeNull());
  expect(inlineList().map(({ textContent }) => textContent)).toEqual([text]);
  expect(alarmList()).toHaveLength(0);
});

test('a failed delete replaces the previous success notice with the central alarm', async () => {
  storedTaskList = [task, { ...task, taskId: 2, taskNm: '회의록' }];
  await openPage('/dashboard/tasks');
  failureMap.set('POST /api/v1/task/2/delete', () =>
    Response.json({ status: true, message: '', result: { taskId: 2, deletedYn: true } }),
  );
  await click('회의록 삭제');
  storedTaskList = [task];
  await click('업무 삭제 확인');
  const notice = () => document.querySelector('[data-position="inline"]')?.textContent;
  await settle(() => expect(notice()).toContain('업무를 삭제했습니다.'));
  failureMap.set(requestOf(DELETE_TASK), envelope);
  await displayRowList.find(({ operation }) => operation === DELETE_TASK)?.send();
  await settle(() => expect(alarmList()).toHaveLength(1));
  expect(notice()).toBeUndefined();
});

test.each([
  ['closed', () => click('닫기')],
  [
    'left through a link that is still loading',
    () => act(async () => getByRole(dialogOf('작업 공간')(), 'link', '설정').click()),
  ],
])('a logout failure is shown in the drawer again after it was %s', async (_name, leave) => {
  vi.spyOn(window, 'matchMedia').mockImplementation((media) =>
    Object.assign(new EventTarget() as MediaQueryList, { matches: false, media }),
  );
  await openPage('/dashboard/tasks');
  let fail: (response: Response) => void = () => {};
  failureMap.set(requestOf(LOGOUT), () => new Promise((resolve) => (fail = resolve)));
  await click('메뉴');
  await click('로그아웃');
  let load: (response: Response) => void = () => {};
  failureMap.set(requestOf(GET_PROFILE), () => new Promise((resolve) => (load = resolve)));
  await leave();
  expect(document.querySelector('dialog[open]')).toBeNull();
  await act(async () => fail(envelope()));
  const expectAlert = () => expect(document.querySelector('dialog[open] [role="alert"]')).not.toBeNull();
  await settle(expectAlert);
  await act(async () => load(Response.json({ status: true, message: '', result: profile })));
  await settle(() => expect(router.state.status).toBe('idle'));
  expectAlert();
  expect(alarmList()).toHaveLength(0);
});

test.each([
  ['/dashboard', GET_STATS, '대시보드'],
  ['/dashboard', LIST_TASKS, '대시보드'],
  ['/dashboard/tasks', LIST_TASKS, '업무 목록'],
  ['/dashboard/settings', GET_PROFILE, '설정'],
  ['/dashboard', GET_SESSION, '대시보드'],
])('%s shows a failed loader once and retries through the router', async (path, operation, heading) => {
  const reload = vi.spyOn(window.location, 'reload').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  failureMap.set(requestOf(operation), envelope);
  await openPage(path);
  const text =
    operation === GET_SESSION ? TRANSPORT_MESSAGE : `서버가 보낸 문구\n오류 코드 FIXTURE_409 · 요청 ID ${REQUEST_ID}`;
  const expectFailure = () => {
    expect(document.querySelector('main h1')?.textContent).toBe('작업 공간을 열 수 없습니다.');
    expect(inlineList().map(({ textContent }) => textContent)).toEqual([text]);
    expect(alarmList()).toHaveLength(0);
  };
  expectFailure();
  requestList = [];
  await click('다시 시도');
  await settle(() => expect(requestList).toContain(requestOf(operation)));
  await settle(() => expect(button('다시 시도').disabled).toBe(false));
  expectFailure();
  failureMap.clear();
  await click('다시 시도');
  await settle(() => expect(document.querySelector('main h1')?.textContent).toBe(heading));
  expect(inlineList()).toHaveLength(0);
  expect(reload).not.toHaveBeenCalled();
});

test('a repeated alarm replaces the request ID, and a hidden one is shown again', async () => {
  await openPage('/dashboard');
  const { notificationStore } = router.options.context;
  let count = 0;
  const failWithNextId = () => envelope(500, 'HTTP_500_INTERNAL', '서버 오류', `request-${++count}`);
  failureMap.set(requestOf(GET_STATS), failWithNextId);
  failureMap.set(requestOf(LIST_TASKS), failWithNextId);
  await click('새로고침');
  await settle(() => expect(count).toBe(2));
  await settle(() =>
    expect(alarmList().map(({ textContent }) => textContent)).toEqual([expect.stringMatching(/request-2$/)]),
  );
  await click('다시 시도');
  await settle(() =>
    expect(alarmList().map(({ textContent }) => textContent)).toEqual([expect.stringMatching(/request-4$/)]),
  );
  act(() => {
    for (const message of ['저장 1', '저장 2', '저장 3']) notificationStore.getState().notifySuccess(message);
  });
  await click('다시 시도');
  await settle(() => expect(alarmList()[0].textContent).toMatch(/^서버 오류\n.*request-6$/));
  act(() => notificationStore.getState().notifySuccess('저장 4'));
  expect(document.body.textContent).not.toContain('서버 오류');
  await click('다시 시도');
  await settle(() => expect(alarmList().at(-1)?.textContent).toMatch(/^서버 오류\n.*request-8$/));
  const repeated = notificationStore.getState().notificationList.filter(({ message }) => message === '서버 오류');
  expect(repeated).toHaveLength(1);
});

test.each([
  ['DELETE_TASK', DELETE_TASK],
  ['GET_TASK in the editor', GET_TASK],
  ['GET_TASK in the row', GET_TASK],
  ['UPDATE_TASK', UPDATE_TASK],
])('a task already deleted elsewhere is removed and announced once by %s', async (name, operation) => {
  await openPage('/dashboard/tasks');
  storedTaskList = [];
  failureMap.set(requestOf(operation), () => envelope(404, 'TASK_404_NOT_FOUND', '업무를 찾을 수 없습니다'));
  await displayRowList.find((row) => row.name === name)?.send();
  // The row leaves the list, and its details with it.
  await settle(() => expect(queryAllByRole(document, 'button', '기존 업무')).toHaveLength(0));
  expect(document.querySelector('dialog[open]')).toBeNull();
  const notice = document.querySelector('[data-position="inline"]');
  const announced = [...alarmList(), ...(notice ? [notice] : [])];
  expect(announced).toHaveLength(1);
  expect(announced[0].textContent).toContain(
    `업무를 찾을 수 없습니다\n오류 코드 TASK_404_NOT_FOUND · 요청 ID ${REQUEST_ID}`,
  );
  expect(alarmList()).toHaveLength(operation === DELETE_TASK ? 1 : 0);
  expect(document.querySelector('[data-toast-surface] [data-tone]')?.getAttribute('data-tone')).toBe('error');
});

test('password failures keep the server text next to what the user can fix', async () => {
  await openPage('/dashboard/settings?tab=security');
  const request = requestOf(CHANGE_PASSWORD);
  failureMap.set(request, () =>
    envelope(400, 'AUTH_400_CURRENT_PASSWORD_INVALID', '현재 비밀번호가 올바르지 않습니다'),
  );
  await displayRowList.find((row) => row.operation === CHANGE_PASSWORD)?.send();
  const current = getByLabel(document, '현재 비밀번호');
  await settle(() => expect(document.activeElement).toBe(current));
  expect(document.getElementById(current.getAttribute('aria-describedby') ?? '')?.textContent).toBe(
    '현재 비밀번호가 올바르지 않습니다',
  );
  expect(inlineList()).toHaveLength(1);
  failureMap.set(request, () => envelope(429, 'AUTH_429_RATE_LIMIT', '요청이 너무 많습니다'));
  await click('비밀번호 변경');
  await settle(() =>
    expect(inlineList().map(({ textContent }) => textContent)).toEqual([
      `요청이 너무 많습니다\n7초 후 다시 시도해 주세요.\n오류 코드 AUTH_429_RATE_LIMIT · 요청 ID ${REQUEST_ID}`,
    ]),
  );
});

test('a query token opens no reset form', async () => {
  isMember = false;
  window.history.replaceState(null, '', `/reset-password?token=${'t'.repeat(43)}`);
  await openPage('/reset-password');
  await settle(() =>
    expect(inlineList().map(({ textContent }) => textContent)).toEqual(['유효한 재설정 링크가 필요합니다.']),
  );
  expect(document.querySelector('main form')).toBeNull();
  expect(requestList).not.toContain(requestOf(COMPLETE_RESET));
});

test('an expired reset link shows the server text and removes the form', async () => {
  isMember = false;
  window.history.replaceState(null, '', `/reset-password#token=${'t'.repeat(43)}`);
  await openPage('/reset-password');
  failureMap.set(requestOf(COMPLETE_RESET), () =>
    envelope(400, 'AUTH_400_RESET_INVALID_OR_EXPIRED', '비밀번호 재설정 링크가 올바르지 않거나 만료되었습니다'),
  );
  await displayRowList.find((row) => row.operation === COMPLETE_RESET)?.send();
  await settle(() => expect(document.querySelector('main form')).toBeNull());
  expect(inlineList().map(({ textContent }) => textContent)).toEqual([
    `비밀번호 재설정 링크가 올바르지 않거나 만료되었습니다\n오류 코드 AUTH_400_RESET_INVALID_OR_EXPIRED · 요청 ID ${REQUEST_ID}`,
  ]);
});
