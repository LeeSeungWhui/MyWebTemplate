// @vitest-environment happy-dom
/**
 * 파일명: tests/form/loginForm.test.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: Core 로그인 화면의 검증·자격 전달·세션 이동 회귀 검증
 */

import { ValidationHost } from '@myweb/ui/form/ValidationHost';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, type ReactNode, StrictMode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, expect, type Mock, test, vi } from 'vitest';
import type { ApiRouteContext } from '../../src/lib/api/client.ts';
import { NotificationHost } from '../../src/lib/ui/NotificationHost.tsx';
import { getRouter } from '../../src/router.tsx';
import { LoginView } from '../../src/routes/login/-view.tsx';
import { ResetPasswordView } from '../../src/routes/reset-password/-view.tsx';

const routerState = vi.hoisted(() => ({ context: undefined as unknown }));
const transport = vi.fn<typeof fetch>();

vi.mock('@tanstack/react-router', async (importOriginal) => {
  const { createElement } = await import('react');
  return {
    ...(await importOriginal<object>()),
    useRouter: () => ({ options: { context: routerState.context } }),
    Link: ({ to, children }: { to: string; children: ReactNode }) => createElement('a', { href: to }, children),
  };
});

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  transport.mockReset();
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

/** 로그인 문맥 구성 결과 계약 */
interface LoginContextResult {
  /** 라우터 API 문맥 */
  context: ApiRouteContext;
  /** 신원 변경 통지 감시 */
  notify: Mock<() => void>;
}

/** @description 로그인 화면용 문맥과 이동 감시 구성 */
const createLoginContext = (): LoginContextResult => {
  const notify = vi.fn<() => void>();
  const context = getRouter().options.context;
  context.identityChanges.notify = notify;
  context.apiClient = transport;
  routerState.context = context;
  return { context, notify };
};

/** @description 식별자로 단일 요소 조회 */
const findNode = <T extends HTMLElement>(selector: string): T => {
  const element = container.querySelector<T>(selector);
  if (!element) throw new Error(`Missing rendered element ${selector}`);
  return element;
};

/** @description React 제어 입력에 새 문자열 값 전달 */
const changeValue = (control: HTMLInputElement, nextValue: string): void => {
  act(() => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(control), 'value')?.set?.call(control, nextValue);
    control.dispatchEvent(new InputEvent('input', { bubbles: true, data: nextValue }));
  });
};

/** @description 로그인 폼을 쿼리 프로바이더와 함께 렌더링 */
const renderLogin = (context: ApiRouteContext): void => {
  act(() =>
    root.render(
      <QueryClientProvider client={context.queryClient}>
        <NotificationHost notificationStore={context.notificationStore} />
        <ValidationHost>
          <LoginView context={context} nextPath="/dashboard" />
        </ValidationHost>
      </QueryClientProvider>,
    ),
  );
};

test('StrictMode consumes the reset link once and clears it after submission', async () => {
  const { context, notify } = createLoginContext();
  const token = 'A'.repeat(43);
  const previousUrl = window.location.href;
  window.history.replaceState(null, '', `/reset-password#token=${token}`);
  const scrub = vi.spyOn(window.history, 'replaceState');
  transport.mockResolvedValue(Response.json({ status: true, message: '완료', result: { completed: true } }));
  try {
    await act(async () => {
      root.render(
        <StrictMode>
          <QueryClientProvider client={context.queryClient}>
            <ResetPasswordView context={context} />
          </QueryClientProvider>
        </StrictMode>,
      );
    });
    expect(scrub).toHaveBeenCalledOnce();
    expect(window.location.search + window.location.hash).toBe('');
    changeValue(findNode<HTMLInputElement>('#reset-password'), 'password1');
    await act(async () => {
      findNode<HTMLButtonElement>('button[type="submit"]').click();
      await vi.waitFor(() => expect(notify).toHaveBeenCalledOnce());
    });
    const request = transport.mock.calls[0][0];
    expect(request).toBeInstanceOf(Request);
    if (request instanceof Request) expect(await request.json()).toEqual({ token, newPassword: 'password1' });
    expect(context.queryClient.getMutationCache().getAll()).toHaveLength(0);
    expect(container.querySelector('#reset-password')).toBeNull();
    expect(container.textContent).toContain('비밀번호를 변경했습니다.');
    expect(container.textContent).not.toContain('유효한 재설정 링크');
  } finally {
    window.history.replaceState(null, '', previousUrl);
  }
});

test('the server neither reads the reset link nor judges it, and a link without a token opens no form', () => {
  const { context } = createLoginContext();
  const previousUrl = window.location.href;
  const page = (
    <QueryClientProvider client={context.queryClient}>
      <ResetPasswordView context={context} />
    </QueryClientProvider>
  );
  try {
    window.history.replaceState(null, '', '/reset-password#token=mailed');
    const html = renderToString(page);
    expect(html).toContain('비밀번호 재설정');
    expect(html).not.toContain('유효한 재설정 링크가 필요합니다.');
    expect(html).not.toContain('reset-password-form');
    expect(window.location.hash).toBe('#token=mailed');

    window.history.replaceState(null, '', '/reset-password#token=');
    act(() => root.render(page));
    expect(container.querySelector('[role="alert"]')?.textContent).toBe('유효한 재설정 링크가 필요합니다.');
    expect(container.querySelector('#reset-password-form')).toBeNull();
    expect(window.location.hash).toBe('');
  } finally {
    window.history.replaceState(null, '', previousUrl);
  }
});

test('the reset token never enters the document or the form values', async () => {
  const { context } = createLoginContext();
  const previousUrl = window.location.href;
  const token = 'B'.repeat(43);
  try {
    window.history.replaceState(null, '', `/reset-password#token=${token}`);
    await act(async () =>
      root.render(
        <QueryClientProvider client={context.queryClient}>
          <ResetPasswordView context={context} />
        </QueryClientProvider>,
      ),
    );
    const form = findNode<HTMLFormElement>('#reset-password-form');
    expect([...form.elements].filter((control) => control instanceof HTMLInputElement)).toHaveLength(1);
    expect(document.documentElement.outerHTML).not.toContain(token);
  } finally {
    window.history.replaceState(null, '', previousUrl);
  }
});

test('only a 204 response notifies the session and replaces the sanitized destination', async () => {
  const { context, notify } = createLoginContext();
  const replaceSpy = vi.spyOn(window.location, 'replace').mockImplementation(() => {});
  transport.mockResolvedValue(new Response(null, { status: 204 }));
  renderLogin(context);
  changeValue(findNode<HTMLInputElement>('#login-email'), ' user@example.com ');
  changeValue(findNode<HTMLInputElement>('#login-password'), 'password1');
  await act(async () => {
    findNode<HTMLButtonElement>('button[type="submit"]').click();
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
  expect(transport).toHaveBeenCalledOnce();
  const request = transport.mock.calls[0][0];
  expect(request).toBeInstanceOf(Request);
  if (request instanceof Request)
    expect(await request.json()).toEqual({
      username: 'user@example.com',
      password: 'password1',
      rememberMe: false,
    });
  expect(context.queryClient.getMutationCache().getAll()).toHaveLength(0);
  expect(notify).toHaveBeenCalledOnce();
  expect(replaceSpy).toHaveBeenCalledExactlyOnceWith('/dashboard');
});

test('shows the backend credentials message and keeps the destination for a 401 response', async () => {
  const { context, notify } = createLoginContext();
  const replaceSpy = vi.spyOn(window.location, 'replace').mockImplementation(() => {});
  transport.mockResolvedValue(
    Response.json(
      {
        status: false,
        code: 'AUTH_401_UNAUTHORIZED',
        message: '이메일 또는 비밀번호를 확인해 주세요.',
        requestId: null,
      },
      { status: 401 },
    ),
  );
  renderLogin(context);
  changeValue(findNode<HTMLInputElement>('#login-email'), 'user@example.com');
  changeValue(findNode<HTMLInputElement>('#login-password'), 'password1');
  await act(async () => {
    findNode<HTMLButtonElement>('button[type="submit"]').click();
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
  expect(container.textContent).toContain('이메일 또는 비밀번호를 확인해 주세요.');
  expect(context.notificationStore.getState().notificationList).toHaveLength(0);
  expect(context.queryClient.getMutationCache().getAll()).toHaveLength(0);
  expect(notify).not.toHaveBeenCalled();
  expect(replaceSpy).not.toHaveBeenCalled();
});

test.each(['network', 'non-json', 'gateway', 'unexpected-200', 'abort', 'cancel'])(
  'real login request presents %s failure exactly once or stays quiet on cancellation',
  async (kind) => {
    const { context, notify } = createLoginContext();
    const replace = vi.spyOn(window.location, 'replace').mockImplementation(() => {});
    const canceled = kind === 'abort' || kind === 'cancel';
    if (canceled)
      transport.mockRejectedValue(new DOMException('canceled', kind === 'abort' ? 'AbortError' : 'CanceledError'));
    else if (kind === 'network') transport.mockRejectedValue(new TypeError('PRIVATE_FIXTURE_BODY'));
    else if (kind === 'non-json') transport.mockResolvedValue(new Response('PRIVATE_FIXTURE_BODY', { status: 502 }));
    else if (kind === 'unexpected-200') transport.mockResolvedValue(Response.json({}));
    else
      transport.mockResolvedValue(
        Response.json({ status: false, code: 'BFF_503', message: '일시적 장애' }, { status: 503 }),
      );
    renderLogin(context);
    changeValue(findNode<HTMLInputElement>('#login-email'), 'user@example.com');
    changeValue(findNode<HTMLInputElement>('#login-password'), 'password1');
    await act(async () => {
      findNode<HTMLButtonElement>('button[type="submit"]').click();
      await new Promise((resolve) => setTimeout(resolve, 30));
    });
    expect(transport).toHaveBeenCalledOnce();
    expect(notify).not.toHaveBeenCalled();
    expect(replace).not.toHaveBeenCalled();
    expect(context.queryClient.getMutationCache().getAll()).toHaveLength(0);
    expect(context.notificationStore.getState().notificationList).toHaveLength(0);
    expect(container.textContent).not.toMatch(/PRIVATE_FIXTURE_BODY|요청이 취소/);
    const alertTextList = [...container.querySelectorAll('[role="alert"]')].map(({ textContent }) => textContent);
    const transportText = '서비스에 일시적으로 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.';
    expect(alertTextList).toEqual(canceled ? [] : [kind === 'gateway' ? '일시적 장애' : transportText]);
  },
);
test('renders field errors for an empty submission without calling the transport', async () => {
  const { context } = createLoginContext();
  renderLogin(context);
  await act(async () => {
    findNode<HTMLButtonElement>('button[type="submit"]').click();
    await Promise.resolve();
  });
  expect(container.textContent).toContain('올바른 이메일 주소를 입력해 주세요.');
  expect(transport).not.toHaveBeenCalled();
});

/** @description 실패한 제출의 단일 확인창 표시 대기 */
const submitInvalid = async (): Promise<HTMLDialogElement> => {
  await act(async () => {
    findNode<HTMLButtonElement>('button[type="submit"]').click();
    await Promise.resolve();
  });
  expect(container.querySelector('[role="alert"]')).toBeNull();
  return findNode<HTMLDialogElement>('dialog[role="alertdialog"][open]');
};

test('one validation alert at a time, confirm and Escape restore the failing field, corrected values save once', async () => {
  const { context, notify } = createLoginContext();
  const replace = vi.spyOn(window.location, 'replace').mockImplementation(() => {});
  transport.mockResolvedValue(new Response(null, { status: 204 }));
  renderLogin(context);
  const email = findNode<HTMLInputElement>('#login-email');
  const password = findNode<HTMLInputElement>('#login-password');
  const first = await submitInvalid();
  expect(first.textContent).toContain('올바른 이메일 주소를 입력해 주세요.');
  expect(first.textContent).not.toContain('비밀번호를 8자 이상');
  expect(first.querySelectorAll('button')).toHaveLength(1);
  expect(container.querySelector('[role="alert"]')).toBeNull();
  expect(container.querySelectorAll('[role="alertdialog"]')).toHaveLength(1);
  expect(context.notificationStore.getState().notificationList).toHaveLength(0);
  expect(document.activeElement).not.toBe(email);
  expect(email.getAttribute('aria-invalid')).toBe('true');
  const description = document.getElementById(email.getAttribute('aria-describedby') ?? '');
  expect(description?.hidden).toBe(true);
  expect(description?.textContent).toContain('올바른 이메일 주소를 입력해 주세요.');
  act(() => first.querySelector('button')?.click());
  await vi.waitFor(() => expect(document.activeElement).toBe(email));
  changeValue(email, ' user@example.com ');
  const second = await submitInvalid();
  expect(second.textContent).toContain('비밀번호를 8자 이상 입력해 주세요.');
  act(() => {
    second.dispatchEvent(new Event('cancel', { bubbles: true, cancelable: true }));
  });
  await vi.waitFor(() => expect(document.activeElement).toBe(password));
  expect(transport).not.toHaveBeenCalled();
  changeValue(password, 'password1');
  await act(async () => {
    findNode<HTMLButtonElement>('button[type="submit"]').click();
    await vi.waitFor(() => expect(notify).toHaveBeenCalledOnce());
  });
  expect(transport).toHaveBeenCalledOnce();
  expect(replace).toHaveBeenCalledWith('/dashboard');
  const request = transport.mock.calls[0][0];
  if (!(request instanceof Request)) throw new Error('BFF request expected');
  expect(await request.json()).toEqual({ username: 'user@example.com', password: 'password1', rememberMe: false });
  expect(container.querySelector('[role="alertdialog"]')).toBeNull();
});

test('resubmitting a still-invalid email refreshes the first issue even when the password was untouched', async () => {
  const { context } = createLoginContext();
  renderLogin(context);
  const email = findNode<HTMLInputElement>('#login-email');
  const password = findNode<HTMLInputElement>('#login-password');
  for (const invalidEmail of ['bad', 'bad2']) {
    changeValue(email, invalidEmail);
    const alert = await submitInvalid();
    expect(alert.textContent).toContain('올바른 이메일 주소를 입력해 주세요.');
    expect(alert.textContent).not.toContain('비밀번호를 8자 이상');
    expect(email.getAttribute('aria-invalid')).toBe('true');
    expect(password.getAttribute('aria-invalid')).toBe('true');
    expect(document.getElementById(email.getAttribute('aria-describedby') ?? '')?.textContent).toContain(
      '올바른 이메일 주소를 입력해 주세요.',
    );
    act(() => alert.querySelector('button')?.click());
    await vi.waitFor(() => expect(document.activeElement).toBe(email));
  }
  expect(transport).not.toHaveBeenCalled();
});

test('late dismissal never transfers focus to a newly mounted form with the same IDs', async () => {
  const { context } = createLoginContext();
  renderLogin(context);
  const first = await submitInvalid();
  act(() =>
    root.render(
      <QueryClientProvider client={context.queryClient}>
        <NotificationHost notificationStore={context.notificationStore} />
        <ValidationHost>
          <LoginView key="replacement" context={context} nextPath="/dashboard" />
        </ValidationHost>
      </QueryClientProvider>,
    ),
  );
  const replacement = findNode<HTMLInputElement>('#login-email');
  const focus = vi.spyOn(replacement, 'focus');
  act(() => first.querySelector('button')?.click());
  await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  expect(focus).not.toHaveBeenCalled();
  expect(transport).not.toHaveBeenCalled();
});
