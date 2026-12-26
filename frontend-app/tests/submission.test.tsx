import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { useState } from 'react';
import { Alert, Linking } from 'react-native';
import { Registration } from '../src/api/registration.ts';
import { Session } from '../src/api/session.ts';
import { Transport } from '../src/api/transport.ts';
import { Auth } from '../src/features/auth/Auth.tsx';
import { Settings } from '../src/features/settings/Settings.tsx';
import type { Drafts, Selection } from '../src/features/tasks/drafts.ts';
import { Tasks } from '../src/features/tasks/Tasks.tsx';
import { defaults } from '../src/features/tasks/taskFilters.ts';

let mockRegistration: Registration;
let mockKey = 0;
jest.mock('../src/api/runtime.ts', () => ({
  core: 'https://web.example.invalid',
  get registration() {
    return mockRegistration;
  },
}));
jest.mock('@react-navigation/native', () => ({ usePreventRemove: jest.fn() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => `attempt-${++mockKey}` }));
jest.mock('@expo/vector-icons/Feather', () => ({ __esModule: true, default: () => null }));

const origin = 'https://api.example.invalid';
const ok = (result: object, status = 200) =>
  new Response(JSON.stringify({ status: true, message: 'ok', result }), { status });
async function member(reply: (path: string, init: RequestInit) => Response) {
  const http = new Transport(origin, async (url, init) => {
    const path = String(url).slice(`${origin}/api/v1/`.length);
    if (path === 'auth/app/login')
      return ok({
        accessToken: 'test-a',
        refreshToken: 'test-b',
        tokenType: 'bearer',
        expiresIn: 60,
        refreshExpiresIn: 120,
      });
    if (path === 'auth/me') return ok({ username: 'test@example.invalid' });
    return reply(path, init ?? {});
  });
  const session = new Session(http, jest.fn());
  await session.login({ username: 'test@example.invalid', password: 'test-only' });
  return session;
}

const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));
const change = (label: string, text: string) => fireEvent.changeText(screen.getByLabelText(label), text);

afterEach(() => {
  jest.restoreAllMocks();
});

test('signup validates in screen order, has no second inline error, then sends normalized fields once', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const requests: unknown[] = [];
  mockRegistration = new Registration(
    new Transport(origin, async (_url, init) => {
      requests.push(JSON.parse(String(init?.body)));
      return ok({ userId: 'test', userNm: '홍길동' }, 201);
    }),
  );
  await render(<Auth route="signup" open={jest.fn()} login={jest.fn()} back={jest.fn()} />);
  await press('회원가입');
  expect(alert.mock.calls[0]?.[1]).toBe('이름은 2~80자로 입력해 주세요.');
  expect(screen.queryByRole('alert')).toBeNull();
  await act(() => alert.mock.calls[0]?.[2]?.[0]?.onPress?.());
  await change('이름', ' 홍길동 ');
  await press('회원가입');
  expect(alert.mock.calls[1]?.[1]).toBe('올바른 이메일 주소를 입력해 주세요.');
  await act(() => alert.mock.calls[1]?.[2]?.[0]?.onPress?.());
  await change('이메일', ' test@example.invalid ');
  await press('회원가입');
  expect(alert.mock.calls[2]?.[1]).toBe('비밀번호를 8~256자로 입력해 주세요.');
  expect(requests).toEqual([]);
  await act(() => alert.mock.calls[2]?.[2]?.[0]?.onPress?.());
  await change('비밀번호', ' test-only ');
  await press('회원가입');
  expect(await screen.findByText('가입되었습니다. 새 계정으로 로그인해 주세요.')).toBeTruthy();
  expect(requests).toEqual([{ userNm: '홍길동', emailTxt: 'test@example.invalid', password: ' test-only ' }]);
  expect(alert).toHaveBeenCalledTimes(3);
});

function TaskWorkspace({ session }: { session: Session }) {
  const [selection, select] = useState<Selection>(null);
  const [drafts] = useState<Drafts>(() => new Map());
  return (
    <Tasks
      session={session}
      drafts={drafts}
      writable
      revision={0}
      selection={selection}
      select={select}
      changed={jest.fn()}
      setWriting={jest.fn()}
    />
  );
}

test('task search and editor keep the failed draft and retry key; zero is submitted and detail and list reload', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const writes: { key: string | null; body: unknown }[] = [];
  const reads: string[] = [];
  const body = { taskNm: '새 업무', taskDesc: '', taskAmt: '0', taskSt: 'ready', tagJson: [] };
  const saved = {
    ...body,
    taskId: 1,
    insertDt: '2026-12-24T15:30:00.123+00:00',
    updateDt: '2026-12-24T15:30:00.123+00:00',
  };
  const session = await member((path, init) => {
    if (path === 'task') {
      writes.push({
        key: new Headers(init.headers).get('Idempotency-Key'),
        body: JSON.parse(String(init.body)),
      });
      return writes.length === 1 ? new Response(null, { status: 503 }) : ok(saved, 201);
    }
    reads.push(path);
    if (path === 'task/1') return ok(saved);
    const q = new URLSearchParams(path.split('?')[1]).get('q') ?? '';
    return new Response(
      JSON.stringify({
        status: true,
        message: 'ok',
        result: { listMetaObj: { ...defaults, q, totalCount: 0 }, taskList: [] },
      }),
    );
  });
  await render(<TaskWorkspace session={session} />);
  await screen.findByText('아직 등록한 업무가 없습니다.');
  await change('업무 검색', '가'.repeat(101));
  await press('검색 적용');
  expect(alert.mock.calls[0]?.[1]).toBe('검색어를 100자 이하로 입력해 주세요.');
  expect(screen.queryByRole('alert')).toBeNull();
  expect(reads).toHaveLength(1);
  await act(() => alert.mock.calls[0]?.[2]?.[0]?.onPress?.());
  await change('업무 검색', ' 값 ');
  await press('검색 적용');
  await screen.findByText('조건에 맞는 업무가 없습니다.');
  await press('업무 등록');
  await change('금액 (원)', ' ');
  await press('등록 저장');
  expect(alert.mock.calls[1]?.[1]).toBe('제목은 1~200자로 입력해 주세요.');
  await act(() => alert.mock.calls[1]?.[2]?.[0]?.onPress?.());
  await change('제목', ' 새 업무 ');
  await press('등록 저장');
  expect(alert.mock.calls[2]?.[1]).toBe('유효한 금액을 입력해 주세요.');
  expect(writes).toEqual([]);
  await act(() => alert.mock.calls[2]?.[2]?.[0]?.onPress?.());
  await change('금액 (원)', ' 0 ');
  await press('등록 저장');
  await screen.findByText(/서비스가 일시적으로 불안정합니다/);
  await press('목록');
  await press('등록 이어쓰기');
  expect(screen.getByLabelText('제목').props.value).toBe(' 새 업무 ');
  expect(screen.getByLabelText('금액 (원)').props.value).toBe(' 0 ');
  await press('등록 저장');
  await screen.findByText('업무 상세');
  await screen.findByText('새 업무');
  expect(writes[0]?.key).toMatch(/^attempt-/);
  expect(writes).toEqual([
    { key: writes[0]?.key, body },
    { key: writes[0]?.key, body },
  ]);
  expect(reads.filter((path) => path.endsWith('&q=%EA%B0%92'))).toHaveLength(2);
  expect(reads).toContain('task/1');
  expect(alert).toHaveBeenCalledTimes(3);
});

test('pages move one at a time, follow a shrinking list back to its last page, and restart with new conditions', async () => {
  const reads: string[] = [];
  let totalCount = 45;
  const session = await member((path) => {
    reads.push(path);
    const params = new URLSearchParams(path.split('?')[1]);
    const [page, size] = [Number(params.get('page')), Number(params.get('size'))];
    const length = Math.max(0, Math.min(size, totalCount - (page - 1) * size));
    return ok({
      listMetaObj: { ...defaults, page, size, taskSt: params.get('taskSt') ?? '', totalCount },
      taskList: Array.from({ length }, (_, index) => ({
        taskId: (page - 1) * size + index + 1,
        taskNm: `업무 ${(page - 1) * size + index + 1}`,
        taskDesc: '',
        taskAmt: '0',
        taskSt: 'ready',
        tagJson: [],
        insertDt: '2026-12-24T15:30:00.123+00:00',
        updateDt: '2026-12-24T15:30:00.123+00:00',
      })),
    });
  });
  const button = (name: string) => screen.getByRole('button', { name });
  await render(<TaskWorkspace session={session} />);
  await screen.findByText('1 / 3쪽');
  expect(button('이전')).toBeDisabled();
  await press('다음');
  await screen.findByText('업무 21');
  await waitFor(() => expect(button('이전')).toBeEnabled());
  await press('다음');
  await screen.findByText('업무 45');
  await waitFor(() => expect(button('이전')).toBeEnabled());
  expect(button('다음')).toBeDisabled();
  await press('이전');
  await screen.findByText('2 / 3쪽');
  await waitFor(() => expect(button('다음')).toBeEnabled());
  await press('다음');
  await screen.findByText('업무 45');

  // Another device deleted all but the first page.
  totalCount = 3;
  await press('새로고침');
  await screen.findByText('1 / 1쪽');
  await screen.findByText('업무 3');
  expect(screen.queryByText('업무 45')).toBeNull();
  expect(reads.map((path) => new URLSearchParams(path.split('?')[1]).get('page')).join()).toBe('1,2,3,2,3,3,1');

  // Choosing conditions reads nothing until they are applied.
  reads.length = 0;
  await press('5개씩');
  await press('실패');
  expect(reads).toEqual([]);
  totalCount = 0;
  await fireEvent(screen.getByLabelText('업무 검색'), 'submitEditing');
  await screen.findByText('조건에 맞는 업무가 없습니다.');
  await press('필터 초기화');
  await screen.findByText('아직 등록한 업무가 없습니다.');
  expect(button('20개씩')).toBeSelected();
  expect(reads).toEqual([
    'task?page=1&size=5&sort=insert_dt_desc&taskSt=failed',
    'task?page=1&size=20&sort=insert_dt_desc',
  ]);
  await press('첫 업무 등록');
  await press('진행 중');
  expect(button('진행 중')).toBeSelected();
  expect(button('등록 저장')).toBeEnabled();
});

test('task filters select both name sorts; editing a Web task does not send its stale tags', async () => {
  const reads: string[] = [];
  const writes: unknown[] = [];
  const item = {
    taskId: 2,
    taskNm: '공동 업무',
    taskDesc: '설명',
    taskAmt: '1.25',
    taskSt: 'done',
    tagJson: ['기존'],
    insertDt: '2026-12-24T15:30:00.123+00:00',
    updateDt: '2026-12-24T15:30:00.123+00:00',
  };
  const session = await member((path, init) => {
    if (path === 'task/2/update') {
      const body = JSON.parse(String(init.body));
      writes.push([new Headers(init.headers).get('Idempotency-Key'), body]);
      Object.assign(item, { tagJson: ['웹 수정'] }, body);
      return ok(item);
    }
    if (path === 'task/2') return ok(item);
    reads.push(path);
    const params = new URLSearchParams(path.split('?')[1]);
    const meta = { ...defaults, sort: params.get('sort'), taskSt: params.get('taskSt') ?? '', totalCount: 1 };
    return new Response(
      JSON.stringify({
        status: true,
        message: 'ok',
        result: { listMetaObj: meta, taskList: [item] },
      }),
    );
  });
  await render(<TaskWorkspace session={session} />);
  await screen.findByText('공동 업무');
  await press('완료');
  await press('제목 오름차순');
  await press('검색 적용');
  await waitFor(() => expect(reads).toContain('task?page=1&size=20&sort=task_nm_asc&taskSt=done'));
  await press('제목 내림차순');
  await press('검색 적용');
  await waitFor(() => expect(reads).toContain('task?page=1&size=20&sort=task_nm_desc&taskSt=done'));
  await screen.findByText('공동 업무');
  await press('공동 업무 상세 보기');
  await screen.findByText('태그 · 기존');
  expect(screen.getByText('완료 · 2026-12-25')).toBeTruthy();
  await press('수정');
  await change('금액 (원)', '0');
  await press('수정 저장');
  await screen.findByText('태그 · 웹 수정');
  expect(writes).toEqual([[null, { taskAmt: '0' }]]);
});

test('an edit sends only what changed, survives a reload, and closes silently when nothing did', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  // The former numeric API could store int(1e40), which is longer than an input may be.
  const longAmount = '10000000000000000303786028427003666890752';
  const item = {
    taskId: 3,
    taskNm: '긴 금액',
    taskDesc: '설명',
    taskAmt: longAmount,
    taskSt: 'ready',
    tagJson: [],
    insertDt: '2026-12-24T15:30:00.123+00:00',
    updateDt: '2026-12-24T15:30:00.123+00:00',
  };
  const writes: unknown[] = [];
  const changed = jest.fn();
  let answerLost = false;
  const session = await member((path, init) => {
    if (path === 'task/3/update') {
      const body = JSON.parse(String(init.body));
      writes.push(body);
      Object.assign(item, body);
      return answerLost ? new Response(null, { status: 503 }) : ok(item);
    }
    if (path === 'task/3') return ok(item);
    return ok({ listMetaObj: { ...defaults, totalCount: 1 }, taskList: [item] });
  });
  const drafts: Drafts = new Map();
  const editor = (revision: number, selection: number | null = 3) => (
    <Tasks
      session={session}
      drafts={drafts}
      writable
      revision={revision}
      selection={selection}
      select={jest.fn()}
      changed={changed}
      setWriting={jest.fn()}
    />
  );
  await render(editor(0));
  await screen.findByText('10,000,000,000,000,000,303,786,028,427,003,666,890,752원');

  await press('수정');
  await press('수정 저장');
  await screen.findByText('업무 상세');
  await press('수정');
  await change('제목', '다른 제목');
  await change('제목', ' 긴 금액 ');
  await change('설명', '설명  ');
  await change('금액 (원)', ` ${longAmount} `);
  await press('수정 저장');
  await screen.findByText('업무 상세');
  expect(writes).toEqual([]);
  expect(changed).not.toHaveBeenCalled();
  expect(screen.queryByText('저장했습니다.')).toBeNull();

  await press('수정');
  for (const invalid of ['', '5000-', '1e', '1-2', '.', '1'.repeat(50)]) {
    await change('금액 (원)', invalid);
    await press('수정 저장');
    const [, message, buttons] = alert.mock.calls.at(-1) ?? [];
    expect(message).toBe('유효한 금액을 입력해 주세요.');
    await act(() => buttons?.[0]?.onPress?.());
  }
  await change('금액 (원)', longAmount);
  await change('제목', '새 제목');
  // Another device changes the untouched fields and this screen reloads them mid-edit, also from the list.
  Object.assign(item, { taskDesc: '다른 기기의 설명', taskAmt: '7' });
  await screen.rerender(editor(1));
  await waitFor(() => expect(screen.getByRole('button', { name: '수정 저장' })).toBeEnabled());
  await change('제목', '새  제목');
  await change('제목', '새 제목');
  await screen.rerender(editor(1, null));
  await screen.findByText('업무 등록');
  await screen.rerender(editor(1));
  await waitFor(() => expect(screen.getByRole('button', { name: '수정 저장' })).toBeEnabled());
  await press('수정 저장');
  await screen.findByText('저장했습니다.');
  expect(writes).toEqual([{ taskNm: '새 제목' }]);

  await press('수정');
  await change('설명', '');
  await press('수정 저장');
  await screen.findByText('설명이 없습니다.');
  expect(writes).toEqual([{ taskNm: '새 제목' }, { taskDesc: '' }]);

  // A save whose answer is lost may have been stored, so the amount put back must reach the server.
  writes.length = 0;
  answerLost = true;
  await press('수정');
  await change('금액 (원)', '200');
  await press('수정 저장');
  await screen.findByText(/서비스가 일시적으로 불안정합니다/);
  answerLost = false;
  await change('금액 (원)', '7');
  await press('수정 저장');
  await screen.findByText('7원');
  expect(writes).toEqual([{ taskAmt: '200' }, { taskAmt: '7' }]);
});

test('only TASK_404_NOT_FOUND shows a deleted task and drops its draft; any other 404 keeps the form', async () => {
  const item = {
    taskId: 4,
    taskNm: '남은 업무',
    taskDesc: '설명',
    taskAmt: '10',
    taskSt: 'ready',
    tagJson: [],
    insertDt: '2026-12-24T15:30:00.123+00:00',
    updateDt: '2026-12-24T15:30:00.123+00:00',
  };
  const requestId = '3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b';
  const refusal = (code: string, message: string) =>
    Response.json({ status: false, code, message, requestId }, { status: 404 });
  const proxy = () => new Response('<html>404</html>', { status: 404, headers: { 'Content-Type': 'text/html' } });
  const route = () => refusal('HTTP_404_NOT_FOUND', '경로가 없습니다.');
  const gone = () => refusal('TASK_404_NOT_FOUND', '업무가 없습니다.');
  const answers: { detail?: () => Response; write?: () => Response } = {};
  const session = await member((path) => {
    if (path === 'task/4') return answers.detail?.() ?? ok(item);
    if (path.startsWith('task/4/')) return answers.write?.() ?? ok(item);
    return ok({ listMetaObj: { ...defaults, totalCount: 1 }, taskList: [item] });
  });
  const alertText = async () => (await screen.findByRole('alert')).props.children;
  const deleted = '업무가 삭제되었거나 더 이상 볼 수 없습니다.';
  const proxyText = '해당 항목을 찾을 수 없습니다.';
  const routeText = `경로가 없습니다.\n오류 코드 HTTP_404_NOT_FOUND · 요청 ID ${requestId}`;
  await render(<TaskWorkspace session={session} />);
  await screen.findByText('남은 업무');
  await press('남은 업무 상세 보기');

  // Update: the form and the draft stay, also across the list and a failed reload of the detail.
  await screen.findByText('업무 상세');
  await waitFor(() => expect(screen.getByRole('button', { name: '수정' })).toBeEnabled());
  await press('수정');
  await change('제목', '고친 제목');
  for (const [write, text] of [
    [proxy, proxyText],
    [route, routeText],
  ] as const) {
    answers.write = write;
    await press('수정 저장');
    await waitFor(async () => expect(await alertText()).toBe(text));
    expect(screen.getByLabelText('제목').props.value).toBe('고친 제목');
    expect(screen.queryByText(deleted)).toBeNull();
  }
  await press('목록');
  for (const [detail, text] of [
    [proxy, proxyText],
    [route, routeText],
  ] as const) {
    answers.detail = detail;
    await press('남은 업무 상세 보기');
    expect(await alertText()).toBe(text);
    expect(screen.getByLabelText('제목').props.value).toBe('고친 제목');
    expect(screen.getByRole('button', { name: '수정 저장' })).toBeDisabled();
    await press('목록');
  }
  answers.detail = undefined;
  await press('남은 업무 상세 보기');
  await waitFor(() => expect(screen.getByRole('button', { name: '수정 저장' })).toBeEnabled());
  answers.write = gone;
  await press('수정 저장');
  await screen.findByText(deleted);
  expect(screen.queryByLabelText('제목')).toBeNull();
  await press('목록 다시 불러오기');
  await screen.findByText('목록을 갱신했습니다.');

  // Delete: the confirmation stays usable. The dropped draft no longer opens the editor.
  await press('남은 업무 상세 보기');
  await screen.findByText('업무 상세');
  await waitFor(() => expect(screen.getByRole('button', { name: '삭제' })).toBeEnabled());
  await press('삭제');
  for (const [write, text] of [
    [proxy, proxyText],
    [route, routeText],
  ] as const) {
    answers.write = write;
    await press('삭제 확인');
    await waitFor(() => expect(screen.getAllByRole('alert')[0]?.props.children).toBe(text));
    expect(screen.getByRole('button', { name: '삭제 확인' })).toBeEnabled();
    expect(screen.queryByText(deleted)).toBeNull();
  }
  answers.write = gone;
  await press('삭제 확인');
  await screen.findByText(deleted);
  await press('목록 다시 불러오기');

  // Detail
  answers.detail = proxy;
  await press('남은 업무 상세 보기');
  expect(await alertText()).toBe(proxyText);
  answers.detail = gone;
  await press('다시 시도');
  await screen.findByText(deleted);
});

test('a title of 150 emoji is saved; 201 characters stop at the form', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const writes: { taskNm: string }[] = [];
  const session = await member((path, init) => {
    if (path !== 'task') return ok({ listMetaObj: { ...defaults, totalCount: 0 }, taskList: [] });
    writes.push(JSON.parse(String(init.body)));
    return new Response(null, { status: 503 });
  });
  await render(<TaskWorkspace session={session} />);
  await screen.findByText('아직 등록한 업무가 없습니다.');
  await press('업무 등록');
  await change('제목', '😀'.repeat(201));
  await press('등록 저장');
  expect(alert.mock.calls[0]?.[1]).toBe('제목은 1~200자로 입력해 주세요.');
  expect(writes).toEqual([]);
  await act(() => alert.mock.calls[0]?.[2]?.[0]?.onPress?.());
  await change('제목', '😀'.repeat(150));
  await press('등록 저장');
  await screen.findByText(/서비스가 일시적으로 불안정합니다/);
  expect(writes.map(({ taskNm }) => taskNm)).toEqual(['😀'.repeat(150)]);
});

test('login accepts the same 8 to 256 characters as signup, counting an emoji once', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const login = jest.fn(async () => {});
  await render(<Auth route="login" open={jest.fn()} login={login} back={jest.fn()} />);
  await change('이메일', 'test@example.invalid');
  for (const password of ['😀'.repeat(7), 'a'.repeat(257), '😀'.repeat(257)]) {
    await change('비밀번호', password);
    await press('로그인');
    const [, message, buttons] = alert.mock.calls.at(-1) ?? [];
    expect(message).toBe('비밀번호를 8~256자로 입력해 주세요.');
    await act(() => buttons?.[0]?.onPress?.());
  }
  expect(login).not.toHaveBeenCalled();
  await change('비밀번호', '😀'.repeat(256));
  await press('로그인');
  await waitFor(() => expect(login).toHaveBeenCalledTimes(1));
  expect(login).toHaveBeenCalledWith({
    username: 'test@example.invalid',
    password: '😀'.repeat(256),
    rememberMe: false,
  });
});

test('settings retain a failed name, save name and notifications separately, refetch, and open only the Core security tab', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  const profile = {
    userId: 'test',
    userNm: '이전 이름',
    emailTxt: 'test@example.invalid',
    roleCd: 'user',
    emailNotifyYn: true,
    smsNotifyYn: false,
    pushNotifyYn: true,
  };
  const writes: unknown[] = [];
  let reads = 0;
  const session = await member((path, init) => {
    if (path === 'profile/me') reads++;
    else if (path === 'profile/me/update') {
      const change = JSON.parse(String(init.body));
      writes.push(change);
      if (writes.length === 1) return new Response(null, { status: 503 });
      Object.assign(profile, change);
    } else throw new Error('unexpected request');
    return ok(profile);
  });
  await render(
    <Settings session={session} revision={0} writable username="test" themePicker={null} logout={jest.fn()} />,
  );
  await screen.findByText('프로필 저장');
  expect(
    screen.getByText(
      '비밀번호 변경 및 모든 기기 로그아웃은 기본 브라우저의 웹 보안 설정에서 진행합니다. 기본 브라우저에서 웹에 별도로 로그인해 주세요. 앱의 로그인 정보는 전달하지 않습니다.',
    ),
  ).toBeOnTheScreen();
  await change('이름', ' ');
  await press('프로필 저장');
  expect(alert.mock.calls[0]?.[1]).toBe('이름은 2~80자로 입력해 주세요.');
  expect(screen.queryByRole('alert')).toBeNull();
  expect(writes).toEqual([]);
  await act(() => alert.mock.calls[0]?.[2]?.[0]?.onPress?.());
  await change('이름', ' 새 이름 ');
  await press('프로필 저장');
  await screen.findByText(/서비스가 일시적으로 불안정합니다/);
  expect(screen.getByLabelText('이름').props.value).toBe(' 새 이름 ');
  await press('프로필 저장');
  await screen.findByText('이름을 저장했습니다.');
  await waitFor(() => expect(reads).toBe(2));
  await fireEvent(screen.getByLabelText('이메일 수신'), 'valueChange', false);
  await press('알림 설정 저장');
  await screen.findByText('알림 설정을 저장했습니다.');
  await waitFor(() => expect(reads).toBe(3));
  expect(writes).toEqual([
    { userNm: '새 이름' },
    { userNm: '새 이름' },
    { emailNotifyYn: false, smsNotifyYn: false, pushNotifyYn: true },
  ]);
  await press('웹 보안 설정 열기');
  expect(open.mock.calls).toEqual([['https://web.example.invalid/dashboard/settings?tab=security']]);
  expect(alert).toHaveBeenCalledTimes(1);
});
