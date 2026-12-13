// @vitest-environment happy-dom
/**
 * 파일명: tests/settings/settingsFlows.test.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-13
 * 설명: 설정 탭 사전 조회 분기, 두 독립 폼과 비밀번호 변경 상태 회귀 검증
 */

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, type Mock, test, vi } from 'vitest';
import { PasswordSettings } from '../../src/features/settings/PasswordSettings';
import { ProfileSettings } from '../../src/features/settings/ProfileSettings';
import type { ApiRouteContext } from '../../src/lib/api/client';
import { getMyProfileApiV1ProfileMeGetQueryKey } from '../../src/lib/api/generated/@tanstack/react-query.gen';
import { createClient } from '../../src/lib/api/generated/client';
import type { ProfileMeResponse } from '../../src/lib/api/generated/types.gen';
import type { IdentityChanges } from '../../src/lib/auth/session';
import { createNotificationStore } from '../../src/lib/ui/notificationStore';
import { loadSettings } from '../../src/routes/_protected/dashboard/settings/-loader';

const routerState = vi.hoisted(() => ({ context: undefined as unknown }));

vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useRouter: () => ({ options: { context: routerState.context } }),
}));

const profilePayload: ProfileMeResponse = {
  status: true,
  message: '',
  result: {
    userNo: 1,
    userId: 'member',
    userNm: '기존 이름',
    userEml: 'member@example.invalid',
    roleCd: null,
    notifyEmail: false,
    notifySms: false,
    notifyPush: false,
  },
};
const changedProfilePayload: ProfileMeResponse = {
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
    subscribe: vi.fn(() => () => {}),
  };
  const apiClient = createClient({
    baseUrl: 'http://test.invalid/api/bff',
    fetch: async (request) => fetchMock(request),
  });
  apiClient.interceptors.error.use((error, response) => {
    if (!response || typeof error !== 'object' || error === null) return error;
    const retryAfterHeader = response.headers.get('retry-after');
    const retryAfter = retryAfterHeader && /^\d+$/.test(retryAfterHeader) ? Number(retryAfterHeader) : undefined;
    return Object.assign({}, error, { httpStatus: response.status, retryAfter });
  });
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
 * @param input - 생성 SDK가 전달한 요청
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
  expect(
    context.queryClient.getQueryData(getMyProfileApiV1ProfileMeGetQueryKey({ client: context.apiClient })),
  ).toBeUndefined();
  await loadSettings({ context, deps: { tab: 'profile' } });
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(
    context.queryClient.getQueryData(getMyProfileApiV1ProfileMeGetQueryKey({ client: context.apiClient })),
  ).toEqual(profilePayload);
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
  context.queryClient.setQueryData(
    getMyProfileApiV1ProfileMeGetQueryKey({ client: context.apiClient }),
    profilePayload,
  );
  renderView(<ProfileSettings context={context} isNotifications={false} />, context);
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
  renderView(<ProfileSettings context={context} isNotifications />, context);
  const notificationForm = container.querySelector<HTMLFormElement>('#notification-settings-form');
  if (!notificationForm) throw new Error('Missing notification form');
  expect(notificationForm.noValidate).toBe(true);
  expect(container.querySelector('#profile-settings-form')).toBeNull();
  const emailSwitch =
    container.querySelector<HTMLInputElement>('[role="switch"][id="notifyEmail"]') ??
    container.querySelector<HTMLInputElement>('#notifyEmail');
  if (!emailSwitch) throw new Error('Missing notification switch');
  act(() => emailSwitch.click());
  act(() => findButton((button) => button.textContent === '알림 설정 저장').click());
  await act(async () => {
    await vi.waitFor(() => expect(requestBodyList).toHaveLength(2));
  });
  expect(JSON.parse(requestBodyList[1])).toEqual({ notifyEmail: true, notifySms: false, notifyPush: false });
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
          message: '현재 비밀번호가 일치하지 않습니다.',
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
  expect(container.textContent).toContain('현재 비밀번호가 일치하지 않습니다.');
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
