// @vitest-environment happy-dom
/**
 * 파일명: tests/settings/settingsFlows.test.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 설정 탭 사전 조회 분기, 두 독립 폼, 비밀번호 변경과 모든 기기 로그아웃 상태 회귀 검증
 */

import { ValidationHost } from '@myweb/ui/form/ValidationHost';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, type Mock, test, vi } from 'vitest';
import type { Profile } from '../../src/features/settings/acceptProfile.ts';
import { PasswordSettings } from '../../src/features/settings/PasswordSettings.tsx';
import { ProfileSettings } from '../../src/features/settings/ProfileSettings.tsx';
import { GET_PROFILE } from '../../src/features/settings/profileOperations.ts';
import { SessionSettings } from '../../src/features/settings/SessionSettings.tsx';
import type { ApiRouteContext } from '../../src/lib/api/client.ts';
import { queryKey } from '../../src/lib/api/queryKey.ts';
import type { IdentityChanges } from '../../src/lib/auth/session.ts';
import { createNotificationStore } from '../../src/lib/ui/notificationStore.ts';
import { loadSettings } from '../../src/routes/_protected/dashboard/settings/-loader.ts';

const routerState = vi.hoisted(() => ({ context: undefined as unknown }));

vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useRouter: () => ({ options: { context: routerState.context } }),
}));

const profilePayload: Profile = {
  status: true,
  message: '',
  result: {
    userId: 'member',
    userNm: '기존 이름',
    emailTxt: 'member@example.invalid',
    roleCd: 'user',
    emailNotifyYn: false,
    smsNotifyYn: false,
    pushNotifyYn: false,
  },
};
const changedProfilePayload: Profile = {
  ...profilePayload,
  result: { ...profilePayload.result, userNm: '변경된 이름' },
};

/** 설정 테스트 문맥 계약 */
interface SettingsContextResult {
  /** 라우터 요청 문맥 */
  context: ApiRouteContext;
  /** 신원 변경 통지 감시 */
  notify: Mock<() => void>;
}

let container: HTMLDivElement;
let root: Root;
let fetchMock: Mock<typeof fetch>;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  fetchMock = vi.fn<typeof fetch>();
  vi.stubGlobal('fetch', fetchMock);
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/**
 * @description 라우터 문맥과 실제에 가까운 오류 상태 부착 클라이언트 구성
 * @returns 설정 화면 공용 문맥과 신원 변경 감시
 * @throws 없음
 */
const createSettingsContext = (): SettingsContextResult => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } },
  });
  const notificationStore = createNotificationStore();
  const notify = vi.fn<() => void>();
  const identityChanges: IdentityChanges = {
    notify,
    getSignal: () => new AbortController().signal,
    subscribe: vi.fn(() => () => {}),
  };
  const apiClient = fetchMock;
  const context: ApiRouteContext = { apiClient, identityChanges, queryClient, notificationStore };
  routerState.context = context;
  return { context, notify };
};

/**
 * @description 할당된 클라이언트 문맥으로 요소 렌더링
 * @param element - 렌더링할 화면 요소
 * @param context - 요청별 캐시·클라이언트 문맥
 * @returns 없음
 * @throws 없음
 */
const renderView = (element: ReactNode, context: ApiRouteContext): void => {
  routerState.context = context;
  act(() => root.render(<QueryClientProvider client={context.queryClient}>{element}</QueryClientProvider>));
};

/**
 * @description 제어 입력에 새 문자열 값 전달
 * @param control - 대상 입력
 * @param nextValue - 새 문자열 값
 * @returns 없음
 * @throws 없음
 */
const changeValue = (control: HTMLInputElement, nextValue: string): void => {
  act(() => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(control), 'value')?.set?.call(control, nextValue);
    control.dispatchEvent(new InputEvent('input', { bubbles: true, data: nextValue }));
  });
};

/**
 * @description 조건과 일치하는 렌더링 버튼 조회
 * @param matcher - 버튼 판정 함수
 * @returns 일치하는 버튼
 * @throws 없음
 */
const findButton = (matcher: (button: HTMLButtonElement) => boolean): HTMLButtonElement => {
  const button = [...container.querySelectorAll('button')].find(matcher);
  if (!button) throw new Error('Missing rendered button');
  return button;
};

/**
 * @description 전송 대역이 요청 경로·본문을 기록
 * @param input - API 전송 요청
 * @returns 요청 경로와 본문
 * @throws 본문 읽기 실패 시 전송 예외 전파
 */
const captureRequest = async (input: RequestInfo | URL): Promise<{ path: string; body: string }> => {
  const request = input instanceof Request ? input : new Request(input, { method: 'GET' });
  return {
    path: new URL(request.url).pathname,
    body: request.method === 'GET' ? '' : await request.clone().text(),
  };
};

test('loads the profile only for profile or notification tabs', async () => {
  const { context } = createSettingsContext();
  fetchMock.mockImplementation(async () => Response.json(profilePayload));
  await loadSettings({ context, deps: { tab: 'security' } });
  expect(fetchMock).not.toHaveBeenCalled();
  expect(context.queryClient.getQueryData(queryKey(GET_PROFILE))).toBeUndefined();
  await loadSettings({ context, deps: { tab: 'profile' } });
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(context.queryClient.getQueryData(queryKey(GET_PROFILE))).toEqual(profilePayload);
});

test('renders two independent noValidate forms and submits only their own parsed fields', async () => {
  const { context } = createSettingsContext();
  const requestBodyList: string[] = [];
  fetchMock.mockImplementation(async (input) => {
    const captured = await captureRequest(input);
    if (input instanceof Request && input.method === 'POST') {
      requestBodyList.push(captured.body);
      return Response.json(changedProfilePayload);
    }
    return Response.json(changedProfilePayload);
  });
  context.queryClient.setQueryData(queryKey(GET_PROFILE), profilePayload);
  renderView(<ProfileSettings isNotifications={false} />, context);
  const profileForm = container.querySelector<HTMLFormElement>('#profile-settings-form');
  if (!profileForm) throw new Error('Missing profile form');
  expect(profileForm.noValidate).toBe(true);
  expect(container.querySelector('#notification-settings-form')).toBeNull();
  changeValue(container.querySelector<HTMLInputElement>('#profile-name') ?? new HTMLInputElement(), '  변경된 이름  ');
  act(() => findButton((button) => button.textContent === '프로필 저장').click());
  await act(async () => {
    await vi.waitFor(() => expect(requestBodyList).toHaveLength(1));
    await vi.waitFor(() => expect(context.notificationStore.getState().notificationList).toHaveLength(1));
  });
  expect(JSON.parse(requestBodyList[0])).toEqual({ userNm: '변경된 이름' });
  expect(context.notificationStore.getState().notificationList[0]).toMatchObject({
    message: '설정을 저장했습니다.',
    tone: 'success',
  });
  renderView(<ProfileSettings isNotifications />, context);
  const notificationForm = container.querySelector<HTMLFormElement>('#notification-settings-form');
  if (!notificationForm) throw new Error('Missing notification form');
  expect(notificationForm.noValidate).toBe(true);
  expect(container.querySelector('#profile-settings-form')).toBeNull();
  const emailSwitch =
    container.querySelector<HTMLInputElement>('[role="switch"][id="emailNotifyYn"]') ??
    container.querySelector<HTMLInputElement>('#emailNotifyYn');
  if (!emailSwitch) throw new Error('Missing notification switch');
  act(() => emailSwitch.click());
  act(() => findButton((button) => button.textContent === '알림 설정 저장').click());
  await act(async () => {
    await vi.waitFor(() => expect(requestBodyList).toHaveLength(2));
  });
  expect(JSON.parse(requestBodyList[1])).toEqual({ emailNotifyYn: true, smsNotifyYn: false, pushNotifyYn: false });
});

test('prior confirmation errors do not hide a new password failure on resubmit', async () => {
  const { context } = createSettingsContext();
  renderView(
    <ValidationHost>
      <PasswordSettings context={context} />
    </ValidationHost>,
    context,
  );
  const current = container.querySelector<HTMLInputElement>('#current-password');
  const next = container.querySelector<HTMLInputElement>('#new-password');
  const confirmation = container.querySelector<HTMLInputElement>('#confirm-password');
  if (!current || !next || !confirmation) throw new Error('Missing password inputs');
  const submit = findButton((button) => button.textContent === '비밀번호 변경');
  await act(async () => {
    submit.click();
  });
  const first = container.querySelector('dialog[open]');
  expect(first?.textContent).toContain('현재 비밀번호를 입력해 주세요.');
  act(() => first?.querySelector('button')?.click());
  await vi.waitFor(() => expect(document.activeElement).toBe(current));
  changeValue(current, 'old-pass1');
  changeValue(next, 'short');
  await act(async () => {
    submit.click();
  });
  const second = container.querySelector('dialog[open]');
  expect(second?.textContent).toContain('새 비밀번호를 8자 이상 입력해 주세요.');
  expect(second?.textContent).not.toContain('새 비밀번호가 일치하지 않습니다.');
  expect(current.getAttribute('aria-invalid')).not.toBe('true');
  expect(next.getAttribute('aria-invalid')).toBe('true');
  expect(confirmation.getAttribute('aria-invalid')).toBe('true');
  expect(document.getElementById(next.getAttribute('aria-describedby') ?? '')?.textContent).toContain(
    '새 비밀번호를 8자 이상 입력해 주세요.',
  );
  act(() => second?.querySelector('button')?.click());
  await vi.waitFor(() => expect(document.activeElement).toBe(next));
  expect(fetchMock).not.toHaveBeenCalled();
});

test('omits confirmation, focuses the current password on 400 and projects Retry-After on 429', async () => {
  const { context, notify } = createSettingsContext();
  const requestBodyList: string[] = [];
  fetchMock.mockImplementation(async (input) => {
    const captured = await captureRequest(input);
    requestBodyList.push(captured.body);
    if (requestBodyList.length === 1) {
      return Response.json(
        {
          status: false,
          code: 'AUTH_400_CURRENT_PASSWORD_INVALID',
          message: '현재 비밀번호가 올바르지 않습니다',
          requestId: null,
        },
        { status: 400 },
      );
    }
    if (requestBodyList.length === 2) {
      return Response.json(
        { status: false, code: 'AUTH_429_RATE_LIMIT', message: '요청이 너무 많습니다.', requestId: null },
        { status: 429, headers: { 'Retry-After': '7' } },
      );
    }
    return Response.json({ status: true, message: '', result: { changed: true } }, { status: 200 });
  });
  const replaceSpy = vi.spyOn(window.location, 'replace').mockImplementation(() => {});
  renderView(<PasswordSettings context={context} />, context);
  const currentInput = container.querySelector<HTMLInputElement>('#current-password');
  const newInput = container.querySelector<HTMLInputElement>('#new-password');
  const confirmationInput = container.querySelector<HTMLInputElement>('#confirm-password');
  if (!currentInput || !newInput || !confirmationInput) throw new Error('Missing password inputs');
  changeValue(currentInput, 'old-password');
  changeValue(newInput, 'new-password-1');
  changeValue(confirmationInput, 'new-password-1');
  act(() => findButton((button) => button.textContent === '비밀번호 변경').click());
  await act(async () => {
    await vi.waitFor(() => expect(currentInput.getAttribute('aria-invalid')).toBe('true'));
    await vi.waitFor(() => expect(document.activeElement?.id).toBe('current-password'));
  });
  expect(container.textContent).toContain('현재 비밀번호가 올바르지 않습니다');
  act(() => findButton((button) => button.textContent === '비밀번호 변경').click());
  await act(async () => {
    await vi.waitFor(() => expect(container.textContent).toContain('7초 후 다시 시도해 주세요.'));
  });
  act(() => findButton((button) => button.textContent === '비밀번호 변경').click());
  await act(async () => {
    await vi.waitFor(() => expect(notify).toHaveBeenCalledOnce());
  });
  await act(async () => {
    await vi.waitFor(() => expect(replaceSpy).toHaveBeenCalledExactlyOnceWith('/login'));
  });
  expect(requestBodyList).toHaveLength(3);
  for (const requestBody of requestBodyList) {
    const passwordBody = JSON.parse(requestBody);
    expect(passwordBody).toEqual({ currentPassword: 'old-password', newPassword: 'new-password-1' });
    expect('confirmation' in passwordBody).toBe(false);
  }
});

test('walks password validation in field order, keeps spaces in the two-key body and clears after success', async () => {
  const { context, notify } = createSettingsContext();
  const requestBodyList: string[] = [];
  fetchMock.mockImplementation(async (input) => {
    const captured = await captureRequest(input);
    requestBodyList.push(captured.body);
    return Response.json({ status: true, message: '', result: { changed: true } }, { status: 200 });
  });
  const replaceSpy = vi.spyOn(window.location, 'replace').mockImplementation(() => {});
  renderView(
    <ValidationHost>
      <PasswordSettings context={context} />
    </ValidationHost>,
    context,
  );
  const current = container.querySelector<HTMLInputElement>('#current-password');
  const next = container.querySelector<HTMLInputElement>('#new-password');
  const confirmation = container.querySelector<HTMLInputElement>('#confirm-password');
  if (!current || !next || !confirmation) throw new Error('Missing password inputs');
  const invalidSteps = [
    {
      values: ['', '', ''] as const,
      message: '현재 비밀번호를 입력해 주세요.',
      forbidden: '',
      target: current,
      dismiss: 'confirm' as const,
    },
    {
      values: [' old pass ', 'short', ''] as const,
      message: '새 비밀번호를 8자 이상 입력해 주세요.',
      forbidden: '',
      target: next,
      dismiss: 'cancel' as const,
    },
    {
      values: ['short', 'short', ''] as const,
      message: '새 비밀번호를 8자 이상 입력해 주세요.',
      forbidden: '현재 비밀번호와 다른 비밀번호를 입력해 주세요.',
      target: next,
      dismiss: 'confirm' as const,
    },
    {
      values: ['same-pass-1', 'same-pass-1', 'same-pass-1'] as const,
      message: '현재 비밀번호와 다른 비밀번호를 입력해 주세요.',
      forbidden: '',
      target: next,
      dismiss: 'confirm' as const,
    },
    {
      values: ['old-password', 'new-password-1', 'different-pass'] as const,
      message: '새 비밀번호가 일치하지 않습니다.',
      forbidden: '',
      target: confirmation,
      dismiss: 'cancel' as const,
    },
  ];
  for (const step of invalidSteps) {
    changeValue(current, step.values[0]);
    changeValue(next, step.values[1]);
    changeValue(confirmation, step.values[2]);
    await act(async () => {
      findButton((button) => button.textContent === '비밀번호 변경').click();
      await Promise.resolve();
    });
    const notices = container.querySelectorAll<HTMLDialogElement>('dialog[role="alertdialog"][open]');
    expect(notices).toHaveLength(1);
    const notice = notices[0];
    if (!notice) throw new Error('Missing password validation notice');
    expect(notice.textContent).toContain(step.message);
    if (step.forbidden) expect(notice.textContent).not.toContain(step.forbidden);
    expect(container.querySelectorAll('[role="alertdialog"]')).toHaveLength(1);
    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(context.notificationStore.getState().notificationList).toHaveLength(0);
    if (step.dismiss === 'confirm') {
      act(() => notice.querySelector('button')?.click());
    } else {
      act(() => {
        notice.dispatchEvent(new Event('cancel', { bubbles: true, cancelable: true }));
      });
    }
    await vi.waitFor(() => expect(document.activeElement).toBe(step.target));
    expect(container.querySelector('[role="alertdialog"]')).toBeNull();
  }
  changeValue(current, '  old pass  ');
  changeValue(next, '  next pass  ');
  changeValue(confirmation, '  next pass  ');
  await act(async () => {
    findButton((button) => button.textContent === '비밀번호 변경').click();
    await vi.waitFor(() => expect(requestBodyList).toHaveLength(1));
  });
  const requestBody = JSON.parse(requestBodyList[0]) as Record<string, unknown>;
  expect(Object.keys(requestBody).sort()).toEqual(['currentPassword', 'newPassword']);
  expect(requestBody).toEqual({ currentPassword: '  old pass  ', newPassword: '  next pass  ' });
  await act(async () => {
    await vi.waitFor(() => expect(notify).toHaveBeenCalledOnce());
    await vi.waitFor(() => expect(replaceSpy).toHaveBeenCalledExactlyOnceWith('/login'));
  });
  expect(container.querySelector('[role="alertdialog"]')).toBeNull();
  expect(current.value).toBe('');
  expect(next.value).toBe('');
  expect(confirmation.value).toBe('');
});

/** @description 확인창을 열고 지정한 버튼을 누른 뒤 뒤이은 렌더링까지 반영 */
const answerRevoke = async (answer: string): Promise<void> => {
  act(() => findButton((button) => button.textContent === '모든 기기 로그아웃').click());
  await act(async () => findButton((button) => button.textContent === answer).click());
};

const revokeFailure = (status: number, code: string): Response =>
  Response.json({ status: false, code, message: '서버가 보낸 문구', requestId: 'request-1' }, { status });

test.each(['취소', 'Escape'])('revoke-all sends nothing when the confirmation is left by %s', async (leave) => {
  const { context, notify } = createSettingsContext();
  renderView(<SessionSettings context={context} />, context);
  const opener = findButton((button) => button.textContent === '모든 기기 로그아웃');
  opener.focus();
  act(() => opener.click());
  const dialog = container.querySelector('dialog[open]');
  expect(dialog?.getAttribute('role')).toBe('alertdialog');
  expect(document.getElementById(dialog?.getAttribute('aria-labelledby') ?? '')?.textContent).toBe(
    '모든 기기 로그아웃',
  );
  expect(document.getElementById(dialog?.getAttribute('aria-describedby') ?? '')?.textContent).toBe(
    '모든 기기에서 로그아웃할까요? 현재 기기를 포함한 모든 로그인 세션이 종료됩니다.',
  );
  expect(document.activeElement?.textContent).toBe('취소');
  await act(async () => {
    if (leave === 'Escape') dialog?.dispatchEvent(new Event('cancel', { bubbles: true, cancelable: true }));
    else findButton((button) => button.textContent === leave).click();
  });
  expect(container.querySelector('dialog[open]')).toBeNull();
  expect(document.activeElement).toBe(opener);
  expect(fetchMock).not.toHaveBeenCalled();
  expect(notify).not.toHaveBeenCalled();
});

test.each([
  ['a completed revocation', new Response(null, { status: 204 })],
  ['an already ended session', revokeFailure(401, 'BFF_AUTH_REQUIRED')],
])('%s clears every tab and opens the login page without an error', async (_name, reply) => {
  const { context, notify } = createSettingsContext();
  const replaceSpy = vi.spyOn(window.location, 'replace').mockImplementation(() => {});
  let answer: (response: Response) => void = () => {};
  fetchMock.mockReturnValue(new Promise((resolve) => (answer = resolve)));
  renderView(<SessionSettings context={context} />, context);
  await answerRevoke('모두 로그아웃');
  expect(container.querySelector('dialog[open]')).toBeNull();
  const locked = findButton((button) => button.textContent === '처리 중');
  expect(locked.disabled).toBe(true);
  expect(fetchMock).toHaveBeenCalledOnce();
  const request = fetchMock.mock.calls[0][0] as Request;
  expect([request.method, new URL(request.url).pathname, request.body]).toEqual([
    'POST',
    '/api/bff/auth/revoke-all',
    null,
  ]);
  expect(notify).not.toHaveBeenCalled();
  expect(replaceSpy).not.toHaveBeenCalled();
  await act(async () => {
    answer(reply);
    await vi.waitFor(() => expect(replaceSpy).toHaveBeenCalledExactlyOnceWith('/login'));
  });
  expect(notify).toHaveBeenCalledOnce();
  expect(notify.mock.invocationCallOrder[0]).toBeLessThan(replaceSpy.mock.invocationCallOrder[0]);
  expect(locked.disabled).toBe(true);
  expect(container.querySelector('[role="alert"]')).toBeNull();
  expect(context.notificationStore.getState().notificationList).toHaveLength(0);
});

test('a failed revocation keeps the session, returns the focus and clears its error on retry', async () => {
  const { context, notify } = createSettingsContext();
  const replaceSpy = vi.spyOn(window.location, 'replace').mockImplementation(() => {});
  fetchMock.mockResolvedValueOnce(revokeFailure(503, 'BFF_503'));
  renderView(<SessionSettings context={context} />, context);
  await answerRevoke('모두 로그아웃');
  await act(() =>
    vi.waitFor(() =>
      expect(container.querySelector('[role="alert"]')?.textContent).toBe(
        '서버가 보낸 문구\n오류 코드 BFF_503 · 요청 ID request-1',
      ),
    ),
  );
  const retry = findButton((button) => button.textContent === '모든 기기 로그아웃');
  expect(retry.disabled).toBe(false);
  expect(document.activeElement).toBe(retry);
  expect(notify).not.toHaveBeenCalled();
  expect(replaceSpy).not.toHaveBeenCalled();
  act(() => retry.click());
  expect(container.querySelector('[role="alert"]')).toBeNull();
  fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
  await act(async () => {
    findButton((button) => button.textContent === '모두 로그아웃').click();
    await vi.waitFor(() => expect(replaceSpy).toHaveBeenCalledExactlyOnceWith('/login'));
  });
  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect(notify).toHaveBeenCalledOnce();
});

test('a failed revocation leaves the focus the user has moved elsewhere', async () => {
  const { context } = createSettingsContext();
  let answer: (response: Response) => void = () => {};
  fetchMock.mockReturnValue(new Promise((resolve) => (answer = resolve)));
  renderView(
    <>
      <input aria-label="다른 입력" />
      <SessionSettings context={context} />
    </>,
    context,
  );
  await answerRevoke('모두 로그아웃');
  const elsewhere = container.querySelector('input');
  elsewhere?.focus();
  await act(async () => {
    answer(revokeFailure(503, 'BFF_503'));
    await vi.waitFor(() => expect(container.querySelector('[role="alert"]')).not.toBeNull());
  });
  expect(document.activeElement).toBe(elsewhere);
});

test('a revocation canceled by an identity change shows nothing', async () => {
  const { context, notify } = createSettingsContext();
  fetchMock.mockRejectedValue(new DOMException('canceled', 'AbortError'));
  renderView(<SessionSettings context={context} />, context);
  await answerRevoke('모두 로그아웃');
  await act(() =>
    vi.waitFor(() => expect(findButton((button) => button.textContent === '모든 기기 로그아웃').disabled).toBe(false)),
  );
  expect(container.querySelector('[role="alert"]')).toBeNull();
  expect(notify).not.toHaveBeenCalled();
});
