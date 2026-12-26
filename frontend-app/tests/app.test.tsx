import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo, AppState, type AppStateStatus, BackHandler } from 'react-native';
import App from '../src/App.tsx';
import { ClearFailure } from '../src/api/session.ts';
import type * as transport from '../src/api/transport.ts';
import type * as settings from '../src/features/settings/Settings.tsx';
import { defaults } from '../src/features/tasks/taskFilters.ts';

type Reply = (path: string, init: RequestInit) => Response | Promise<Response>;
let mockReply: Reply;
let mockStored: string | null;
let mockVault: {
  read(): Promise<string | null>;
  write(token: string): Promise<void>;
  clear(): Promise<void>;
};
let mockCrash = false;
let mockThemeLocked = false;
let mockKey = 0;
jest.mock('../src/api/runtime.ts', () => {
  const { Transport } = jest.requireActual<typeof transport>('../src/api/transport.ts');
  const base = 'https://api.example.invalid';
  return {
    brand: 'MyWebTemplate',
    core: 'https://web.example.invalid',
    http: new Transport(base, async (url, init) => mockReply(String(url).slice(`${base}/api/v1/`.length), init ?? {})),
    vault: {
      read: () => mockVault.read(),
      write: (token: string) => mockVault.write(token),
      clear: () => mockVault.clear(),
    },
  };
});
jest.mock('../src/lib/themeStorage.ts', () => ({
  readTheme: async () => 'light',
  saveTheme: async () => {
    if (mockThemeLocked) throw new Error('locked');
  },
}));
jest.mock('../src/features/settings/Settings.tsx', () => {
  const { Settings } = jest.requireActual<typeof settings>('../src/features/settings/Settings.tsx');
  return {
    Settings: (props: Parameters<typeof Settings>[0]) => {
      if (mockCrash) throw new Error('private diagnostic');
      return <Settings {...props} />;
    },
  };
});
jest.mock('expo-crypto', () => ({ randomUUID: () => `attempt-${++mockKey}` }));
jest.mock('@expo/vector-icons/Feather', () => ({ __esModule: true, default: () => null }));
// The real provider renders nothing until a native inset event arrives.
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

const requestId = '3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b';
const expired = '로그인이 만료되었습니다. 다시 로그인해 주세요.';
const offlineText = '연결을 확인하지 못했습니다. 저장·삭제는 연결 후 다시 시도하세요.';
const registered = '업무를 등록했습니다.';
const username = 'test@example.invalid';
const ok = (result: object, status = 200) => Response.json({ status: true, message: 'ok', result }, { status });
const refusal = (status: number, code: string, message: string) =>
  Response.json({ status: false, code, message, requestId }, { status, headers: { 'Retry-After': '2' } });
const unready = () => refusal(503, 'DB_503_NOT_READY', '데이터베이스를 준비하고 있습니다.');
const denied = () => refusal(401, 'AUTH_401_UNAUTHORIZED', '인증이 필요합니다.');
const lost = () => {
  throw new TypeError('Failed to fetch');
};
const stamp = '2026-12-24T15:30:00.123+00:00';
const profile = {
  userId: 'test',
  userNm: '회원',
  emailTxt: username,
  roleCd: 'user',
  emailNotifyYn: true,
  smsNotifyYn: false,
  pushNotifyYn: true,
};

// A small API: `over` answers first, everything else behaves.
let over: { [path: string]: Reply | undefined };
let calls: { path: string; init: RequestInit }[];
let tasks: Map<number, object>;
const count = (start: string) => calls.filter(({ path }) => path.startsWith(start)).length;
const states = new Set<(state: AppStateStatus) => void>();
const backs = new Set<Parameters<typeof BackHandler.addEventListener>[1]>();
beforeEach(() => {
  over = {};
  calls = [];
  mockCrash = false;
  mockThemeLocked = false;
  mockStored = 'stored';
  mockVault = {
    read: async () => mockStored,
    write: async (token) => {
      mockStored = token;
    },
    clear: async () => {
      mockStored = null;
    },
  };
  const task = {
    taskDesc: '설명',
    taskAmt: '10',
    taskSt: 'ready',
    tagJson: [],
    insertDt: stamp,
    updateDt: stamp,
  };
  tasks = new Map([[4, { ...task, taskId: 4, taskNm: '남은 업무' }]]);
  mockReply = (path, init) => {
    calls.push({ path, init });
    const answer = over[path.split('?')[0] ?? ''];
    if (answer) return answer(path, init);
    if (path === 'auth/app/logout') return new Response(null, { status: 204 });
    if (path === 'auth/app/login' || path === 'auth/app/refresh')
      return ok({
        accessToken: 'test-a',
        refreshToken: 'test-b',
        tokenType: 'bearer',
        expiresIn: 60,
        refreshExpiresIn: 120,
      });
    if (path === 'auth/me') return ok({ username });
    if (path.startsWith('profile/')) return ok(profile);
    if (path === 'task/stats') return ok({ totalCount: tasks.size, totalTaskAmt: '10', taskStSummaryList: [] });
    if (path.startsWith('task?')) {
      const size = Number(new URLSearchParams(path.split('?')[1]).get('size'));
      return ok({
        listMetaObj: { ...defaults, size, totalCount: tasks.size },
        taskList: [...tasks.values()],
      });
    }
    const body = init.body ? JSON.parse(String(init.body)) : {};
    if (path === 'task') {
      tasks.set(5, { ...task, ...body, taskId: 5 });
      return ok(tasks.get(5) ?? {}, 201);
    }
    const taskId = Number(path.split('/')[1]);
    if (path.endsWith('/delete')) {
      tasks.delete(taskId);
      return ok({ taskId });
    }
    tasks.set(taskId, { ...tasks.get(taskId), ...body });
    return ok(tasks.get(taskId) ?? {});
  };
  states.clear();
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    states.add(listener);
    return { remove: () => states.delete(listener) };
  });
  backs.clear();
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_type, listener) => {
    backs.add(listener);
    return { remove: () => backs.delete(listener) };
  });
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const button = (name: string) => screen.getByRole('button', { name });
const press = async (name: string) => fireEvent.press(await screen.findByRole('button', { name }));
const change = (label: string, text: string) => fireEvent.changeText(screen.getByLabelText(label), text);
const title = () => screen.getByLabelText('제목').props.value;
const alerts = () => screen.queryAllByRole('alert').map((node) => node.props.children);
const appState = (state: AppStateStatus) =>
  act(async () => {
    for (const listener of [...states]) listener(state);
  });
// Android asks the newest listener first and stops at the first that handled it.
const back = () =>
  act(async () => {
    [...backs].reverse().some((listener) => listener({} as Parameters<typeof listener>[0]));
  });
async function start() {
  await render(<App />);
  await screen.findByText(username);
}
async function signIn() {
  await press('로그인');
  await screen.findByLabelText('이메일');
  await change('이메일', username);
  await change('비밀번호', 'test-only');
  await press('로그인');
  await screen.findByText('최근 업무');
}

test('drafts outlive the workspace: home, Android back and the retry key; signing in again starts empty', async () => {
  await start();
  await press('내 업무');
  await press('업무 등록');
  await change('제목', '쓰던 업무');
  over.task = (path) => (path === 'task' ? unready() : ok({ listMetaObj: defaults, taskList: [] }));
  await press('등록 저장');
  await screen.findByText(/데이터베이스를 준비하고 있습니다/);
  over.task = undefined;
  await press('홈');
  await press('내 업무');
  await press('등록 이어쓰기');
  expect(title()).toBe('쓰던 업무');

  // Editor, list, summary tab, home: each step back keeps both drafts.
  await press('목록');
  await press('남은 업무 상세 보기');
  await waitFor(() => expect(button('수정')).toBeEnabled());
  await press('수정');
  await change('제목', '고치던 업무');
  for (let step = 0; step < 3; step++) await back();
  expect(screen.queryByRole('button', { name: '홈' })).toBeNull();
  await press('내 업무');
  await press('남은 업무 상세 보기');
  expect(title()).toBe('고치던 업무');
  await press('취소 · 초안 지우기');
  await press('목록');
  await press('등록 이어쓰기');
  expect(title()).toBe('쓰던 업무');
  await press('등록 저장');
  await screen.findByText(registered);
  const keys = calls
    .filter(({ path }) => path === 'task')
    .map(({ init }) => new Headers(init.headers).get('Idempotency-Key'));
  expect(keys).toHaveLength(2);
  expect(keys[0]).toMatch(/^attempt-/);
  expect(keys[1]).toBe(keys[0]);
  await press('목록');
  await press('업무 등록');

  // Same account, new sign-in.
  await change('제목', '사라질 업무');
  await press('홈');
  await press('로그아웃');
  await screen.findByText('로그아웃했습니다.');
  await signIn();
  await press('내 업무');
  await press('업무 등록');
  expect(title()).toBe('');
});

test('returning to the app covers nothing, blocks writes only while checking, then reloads what was open', async () => {
  await start();
  await press('내 업무');
  await change('업무 검색', '적용 전 검색어');
  await press('업무 등록');
  await change('제목', '쓰던 업무');
  const cover = () => screen.queryByTestId('privacy-cover');
  expect(cover()).toBeNull();
  for (const state of ['inactive', 'background'] as const) {
    await appState(state);
    expect(cover()).toBeOnTheScreen();
    expect(cover()?.children).toEqual([]);
  }
  const answer = Promise.withResolvers<Response>();
  over['auth/me'] = () => answer.promise;
  const lists = count('task?');
  await appState('active');
  expect(cover()).toBeNull();
  expect(alerts()).toEqual([]);
  expect(button('등록 저장')).toBeDisabled();
  await change('제목', '확인 중에도 쓴다');
  expect(title()).toBe('확인 중에도 쓴다');
  await act(async () => answer.resolve(ok({ username })));
  await waitFor(() => expect(button('등록 저장')).toBeEnabled());
  await waitFor(() => expect(count('task?')).toBeGreaterThan(lists));
  // The list kept its own state, so the navigation was never rebuilt.
  await press('목록');
  expect(screen.getByLabelText('업무 검색').props.value).toBe('적용 전 검색어');
});

test('a failed check shows a banner over the same screen and stops every write until it succeeds', async () => {
  await start();
  await press('내 업무');
  await press('업무 등록');
  await change('제목', '쓰던 업무');
  over['auth/me'] = unready;
  await appState('background');
  await appState('active');
  const code = `오류 코드 DB_503_NOT_READY · 요청 ID ${requestId}`;
  await waitFor(() => expect(alerts()).toEqual([`${offlineText}\n${code}`]));
  expect(screen.queryByText(/데이터베이스를 준비하고/)).toBeNull();
  expect(title()).toBe('쓰던 업무');
  await change('제목', '오프라인에서 쓴 업무');
  expect(button('등록 저장')).toBeDisabled();

  await press('목록');
  await press('남은 업무 상세 보기');
  await waitFor(() => expect(button('수정')).toBeEnabled());
  expect(button('삭제')).toBeDisabled();
  await press('수정');
  await change('제목', '고친 업무');
  expect(button('수정 저장')).toBeDisabled();

  await press('설정');
  await screen.findByText('프로필 저장');
  await change('이름', '새 이름');
  expect(button('프로필 저장')).toBeDisabled();
  expect(button('알림 설정 저장')).toBeDisabled();
  expect(screen.getByRole('button', { name: '다크' })).toBeEnabled();
  for (const logout of screen.getAllByRole('button', { name: '로그아웃' })) expect(logout).toBeEnabled();
  expect(calls.some(({ init, path }) => init.method === 'POST' && !path.startsWith('auth/'))).toBe(false);

  // The banner follows every screen, and a repeated failure keeps it.
  await press('홈');
  over['auth/me'] = lost;
  await press('다시 확인');
  await waitFor(() => expect(alerts()).toEqual([offlineText]));
  over['auth/me'] = undefined;
  await press('다시 확인');
  await waitFor(() => expect(alerts()).toEqual([]));
  await press('내 업무');
  await press('등록 이어쓰기');
  expect(title()).toBe('오프라인에서 쓴 업무');
  expect(button('등록 저장')).toBeEnabled();
  await press('홈');

  // Leaving from the banner ends its state with the session.
  over['auth/me'] = lost;
  await appState('active');
  await waitFor(() => expect(alerts()).toEqual([offlineText]));
  over['auth/me'] = undefined;
  for (const leave of screen.getAllByRole('button', { name: '로그아웃' }).slice(0, 1)) await fireEvent.press(leave);
  await screen.findByText('로그아웃했습니다.');
  await signIn();
  expect(alerts()).toEqual([]);
  await press('내 업무');
  await press('업무 등록');
  expect(title()).toBe('');
  expect(button('등록 저장')).toBeEnabled();
});

test('a limited check counts down in the banner and cannot be repeated early', async () => {
  await start();
  over['auth/me'] = () => refusal(429, 'AUTH_429_RATE_LIMIT', '요청이 많습니다.');
  await appState('active');
  const code = `오류 코드 AUTH_429_RATE_LIMIT · 요청 ID ${requestId}`;
  await waitFor(() => expect(alerts()[0]).toMatch(/\n[12]초 후 다시 시도하세요\.\n/));
  expect(button('다시 확인')).toBeDisabled();
  await waitFor(() => expect(alerts()).toEqual([`${offlineText}\n${code}`]), { timeout: 3500 });
  expect(button('다시 확인')).toBeEnabled();
});

test('an ordinary failure, even a refresh lost twice, stays in its own screen', async () => {
  await start();
  await press('내 업무');
  await screen.findByText('총 1건');
  over.task = lost;
  await press('새로고침');
  await waitFor(() => expect(alerts()).toEqual(['네트워크 연결을 확인한 후 다시 시도해 주세요.']));
  await press('업무 등록');
  expect(button('등록 저장')).toBeEnabled();
  await press('목록');
  over.task = denied;
  over['auth/app/refresh'] = lost;
  await press('새로고침');
  await waitFor(() => expect(count('auth/app/refresh')).toBe(3));
  await waitFor(() => expect(alerts()).toEqual(['네트워크 연결을 확인한 후 다시 시도해 주세요.']));
  expect(screen.queryByText(new RegExp(offlineText))).toBeNull();
  await press('업무 등록');
  await change('제목', '쓸 수 있다');
  expect(button('등록 저장')).toBeEnabled();
  await press('등록 저장');
  await waitFor(() => expect(alerts()).toEqual(['네트워크 연결을 확인한 후 다시 시도해 주세요.']));
  expect(screen.queryByText(new RegExp(offlineText))).toBeNull();
});

test('leaving the app does not cancel a write already sent', async () => {
  await start();
  await press('내 업무');
  await press('업무 등록');
  await change('제목', '보낸 업무');
  const answer = Promise.withResolvers<Response>();
  over.task = (path, init) => {
    if (path !== 'task') return ok({ listMetaObj: defaults, taskList: [] });
    tasks.set(5, { ...tasks.get(4), ...JSON.parse(String(init.body)), taskId: 5 });
    return answer.promise;
  };
  await press('등록 저장');
  await appState('background');
  const sent = calls.find(({ path }) => path === 'task');
  expect(sent?.init.signal?.aborted).toBe(false);
  await act(async () => answer.resolve(ok(tasks.get(5) ?? {}, 201)));
  await appState('active');
  await screen.findByText(registered);
  expect(count('task/5')).toBeGreaterThan(0);
});

test.each([
  ['a refused refresh', () => Object.assign(over, { 'auth/me': denied, 'auth/app/refresh': denied })],
  ['a second 401', () => Object.assign(over, { 'auth/me': denied })],
  ['another identity', () => Object.assign(over, { 'auth/me': () => ok({ username: 'other@example.invalid' }) })],
])('%s on return ends the session at the guest home without its drafts', async (_name, refuse) => {
  await start();
  await press('내 업무');
  await press('업무 등록');
  await change('제목', '사라질 업무');
  refuse();
  await appState('active');
  await screen.findByText(expired);
  expect(alerts()).toEqual([]);
  expect(mockStored).toBeNull();
  over = {};
  await signIn();
  await press('내 업무');
  await press('업무 등록');
  expect(title()).toBe('');
  expect(button('등록 저장')).toBeEnabled();
});

test('a device that cannot delete the stored session keeps the full screen gate', async () => {
  let locked = true;
  const { clear } = mockVault;
  mockVault.clear = async () => {
    if (locked) throw new Error('locked');
    await clear();
  };
  await start();
  await press('로그아웃');
  await screen.findByText('저장 정보 삭제 필요');
  expect(alerts()).toEqual([new ClearFailure().message]);
  await press('다시 삭제');
  await waitFor(() => expect(alerts()).toEqual([new ClearFailure().message]));
  locked = false;
  await press('다시 삭제');
  await screen.findByText('로그아웃했습니다.');
});

test('a leftover sign-in that cannot be deleted at first launch opens the same gate, not a retry', async () => {
  mockVault.read = async () => {
    throw new ClearFailure();
  };
  await render(<App />);
  await screen.findByText('저장 정보 삭제 필요');
  expect(screen.queryByRole('button', { name: '다시 확인' })).toBeNull();
  await press('다시 삭제');
  await screen.findByText('내 업무 공간');
  expect(calls).toEqual([]);
});

test('a rendering error restarts at home with the session and drafts, and shows no diagnostics', async () => {
  // React reports what a boundary caught to the development console.
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  mockStored = null;
  await render(<App />);
  await signIn();
  await press('내 업무');
  await press('업무 등록');
  await change('제목', '쓰던 업무');
  mockCrash = true;
  await press('설정');
  await screen.findByText('문제가 발생했습니다');
  expect(alerts()).toEqual(['화면을 표시하는 중 문제가 발생했습니다. 다시 시도해 주세요.']);
  expect(screen.queryByText(/private diagnostic/)).toBeNull();
  expect(screen.getAllByRole('button')).toHaveLength(1);
  mockCrash = false;
  await press('다시 시도');
  // The sign-in went straight to the summary; the restart does not.
  await screen.findByText('오늘 할 일부터 한눈에.');
  expect(screen.queryByText('최근 업무')).toBeNull();
  expect(screen.getByText(username)).toBeOnTheScreen();
  await press('내 업무');
  await press('등록 이어쓰기');
  expect(title()).toBe('쓰던 업무');
  expect(count('auth/app/login')).toBe(1);
  expect(log).toHaveBeenCalled();
});

test('a new task says so on its detail once: not on the list, nor after an edit or deletion starts', async () => {
  await start();
  await press('내 업무');
  async function register() {
    await press('업무 등록');
    await change('제목', '새 업무');
    await press('등록 저장');
    await screen.findByText(registered);
    await waitFor(() => expect(button('수정')).toBeEnabled());
    expect(screen.getByText('업무 상세')).toBeOnTheScreen();
  }
  await register();
  await press('목록');
  expect(screen.queryByText(registered)).toBeNull();
  await press('새 업무 상세 보기');
  await waitFor(() => expect(button('수정')).toBeEnabled());
  expect(screen.queryByText(registered)).toBeNull();
  await press('목록');

  // Back by the hardware key, then in again from the summary, which does not pass the list.
  await register();
  await back();
  await back();
  expect(screen.getByText('최근 업무')).toBeOnTheScreen();
  await press('새 업무 상세 보기');
  await waitFor(() => expect(button('수정')).toBeEnabled());
  expect(screen.queryByText(registered)).toBeNull();
  await press('목록');

  await register();
  await press('수정');
  expect(screen.queryByText(registered)).toBeNull();
  await press('취소 · 초안 지우기');
  expect(screen.queryByText(registered)).toBeNull();
  await press('목록');

  await register();
  await press('삭제');
  expect(screen.queryByText(registered)).toBeNull();
  await press('삭제 확인');
  await screen.findByText('업무를 삭제했습니다.');
});

test('iOS hears a result once and nothing from a tab or screen behind the visible one', async () => {
  const say = jest.mocked(AccessibilityInfo.announceForAccessibility).mockClear();
  const said = () => say.mock.calls.map(([text]) => text);
  await start();
  await press('대시보드');
  await screen.findByText('최근 업무');
  await press('내 업무');
  await screen.findByText('총 1건');
  await press('업무 등록');
  await change('제목', '새 업무');
  await press('등록 저장');
  await screen.findByText(registered);
  expect(said()).toEqual([registered]);
  say.mockClear();

  // Both visited tabs fail to reload; only the visible one is announced.
  over['task/stats'] = over.task = over['task/5'] = lost;
  await appState('active');
  await waitFor(() => expect(count('task/stats')).toBe(3));
  await waitFor(() => expect(said()).toEqual(['네트워크 연결을 확인한 후 다시 시도해 주세요.']));
  say.mockClear();
  over['auth/me'] = lost;
  await appState('active');
  await waitFor(() => expect(said()).toEqual([offlineText]));
  say.mockClear();

  // Home keeps the same theme picker behind the workspace.
  await press('설정');
  mockThemeLocked = true;
  await press('다크');
  await waitFor(() => expect(said()).toContain('화면 모드는 이 실행에서만 변경됩니다.'));
  expect(said().filter((text) => text.startsWith('화면 모드'))).toHaveLength(1);
});
