import { useState } from 'react';
import { Alert, Linking } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Registration, Session } from '../src/api/session.ts';
import { Transport } from '../src/api/transport.ts';
import { Auth } from '../src/Auth.tsx';
import { Settings } from '../src/Settings.tsx';
import { Tasks, type Selection } from '../src/Tasks.tsx';
import { defaults } from '../src/model.ts';

let mockRegistration: Registration;
let mockKey = 0;
jest.mock('../src/runtime.ts', () => ({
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
  return (
    <Tasks
      session={session}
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
  const saved = { ...body, taskId: 1, insertDt: '2026-12-24T15:30:00.123+00:00', updateDt: '2026-12-24T15:30:00.123+00:00' };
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
  const editor = (revision: number, selection: number | null = 3) => (
    <Tasks
      session={session}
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
    <Settings session={session} revision={0} username="test" themePicker={null} logout={jest.fn()} />,
  );
  await screen.findByText('프로필 저장');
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
