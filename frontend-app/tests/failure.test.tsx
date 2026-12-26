import { AccessibilityInfo, Platform } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import App from '../src/App.tsx';
import type * as transport from '../src/api/transport.ts';
import { explanation, Failure, toFailure } from '../src/lib/failure.ts';
import { Feedback, LoadState, Notice, Shown } from '../src/lib/ui.tsx';

let mockReply: (path: string) => Response;
jest.mock('../src/api/runtime.ts', () => {
  const { Transport } = jest.requireActual<typeof transport>('../src/api/transport.ts');
  const base = 'https://api.example.invalid';
  return {
    brand: 'MyWebTemplate',
    core: 'https://web.example.invalid',
    http: new Transport(base, async (url) => mockReply(String(url).slice(`${base}/api/v1/`.length))),
    vault: { read: async () => 'stored', write: async () => {}, clear: async () => {} },
  };
});
jest.mock('../src/lib/themeStorage.ts', () => ({ readTheme: async () => 'light', saveTheme: async () => {} }));
jest.mock('@expo/vector-icons/Feather', () => ({ __esModule: true, default: () => null }));
// The real provider renders nothing until a native inset event arrives.
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

const requestId = '3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b';
const ok = (result: object) => Response.json({ status: true, message: 'ok', result });
const refusal = (status: number, code: string, message: string) =>
  Response.json({ status: false, code, message, requestId }, { status, headers: { 'Retry-After': '30' } });
const signedIn = (path: string) =>
  path === 'auth/app/refresh'
    ? ok({
        accessToken: 'test-a',
        refreshToken: 'test-b',
        tokenType: 'bearer',
        expiresIn: 60,
        refreshExpiresIn: 120,
      })
    : ok({ username: 'test@example.invalid' });
const alertText = () => screen.getByRole('alert').props.children;

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

test('an error reads as text, remaining wait, then code and request ID; unknown errors stay generic', () => {
  const limited = new Failure('요청이 많습니다.', { status: 429, code: 'AUTH_429_RATE_LIMIT', requestId });
  const code = `오류 코드 AUTH_429_RATE_LIMIT · 요청 ID ${requestId}`;
  expect(explanation(limited, 30)).toBe(`요청이 많습니다.\n30초 후 다시 시도하세요.\n${code}`);
  expect(explanation(limited)).toBe(`요청이 많습니다.\n${code}`);
  expect(explanation(new Failure('네트워크'), 3)).toBe('네트워크\n3초 후 다시 시도하세요.');
  expect(explanation(new Failure('네트워크'))).toBe('네트워크');
  expect(toFailure(limited)).toBe(limited);
  expect(explanation(toFailure(new Error('private diagnostic')))).toBe(
    '처리하지 못했습니다. 잠시 후 다시 시도해 주세요.',
  );
});

test('forms and lists show the same lines and count the wait down', async () => {
  jest.useFakeTimers();
  const error = new Failure('요청이 많습니다.', {
    status: 429,
    code: 'AUTH_429_RATE_LIMIT',
    requestId,
    retryAt: Date.now() + 2000,
  });
  const lines = (wait: string) =>
    `요청이 많습니다.${wait}\n오류 코드 AUTH_429_RATE_LIMIT · 요청 ID ${requestId}`;
  await render(<Feedback action={{ busy: false, error, notice: '', seconds: 2 }} />);
  expect(alertText()).toBe(lines('\n2초 후 다시 시도하세요.'));
  await screen.rerender(<LoadState load={{ pending: false, error, refresh: jest.fn() }} />);
  expect(alertText()).toBe(lines('\n2초 후 다시 시도하세요.'));
  expect(screen.getByRole('button', { name: '2초 후 재시도' })).toBeDisabled();
  await act(() => jest.advanceTimersByTime(2000));
  expect(alertText()).toBe(lines(''));
  expect(screen.getByRole('button', { name: '다시 시도' })).toBeEnabled();
});

test('iOS announces each result once; progress, a countdown and hidden notices stay quiet; Android only has its live region', async () => {
  jest.useFakeTimers();
  const say = jest.mocked(AccessibilityInfo.announceForAccessibility).mockClear();
  const said = () => say.mock.calls.splice(0).map(([text]) => text);
  const limited = () => new Failure('요청이 많습니다.', { status: 429, retryAt: Date.now() + 2000 });
  const idle = { busy: false, notice: '', seconds: 0 };
  const first = limited();
  await render(<Feedback action={idle} />);
  await screen.rerender(<Feedback action={{ ...idle, busy: true }} />);
  expect(screen.getByText('처리 중입니다…').props.accessibilityLiveRegion).toBe('polite');
  expect(said()).toEqual([]);
  await screen.rerender(<Feedback action={{ ...idle, error: first, seconds: 2 }} />);
  await screen.rerender(<Feedback action={{ ...idle, error: first, seconds: 1 }} />);
  await screen.rerender(<Feedback action={{ ...idle, error: first }} />);
  expect(said()).toEqual(['요청이 많습니다.\n2초 후 다시 시도하세요.']);
  // The same failure again is a new result.
  await screen.rerender(<Feedback action={{ ...idle, error: limited() }} />);
  await screen.rerender(<Feedback action={{ ...idle, notice: '저장했습니다.' }} />);
  await screen.rerender(<Feedback action={{ ...idle, notice: '저장했습니다.' }} />);
  expect(said()).toEqual(['요청이 많습니다.', '저장했습니다.']);

  await screen.rerender(<LoadState load={{ pending: false, error: limited(), refresh: jest.fn() }} />);
  await act(() => jest.advanceTimersByTime(2000));
  expect(said()).toEqual(['요청이 많습니다.\n2초 후 다시 시도하세요.']);

  const hidden = (shown: boolean) => (
    <Shown.Provider value={shown}>
      <Notice>가려진 안내</Notice>
    </Shown.Provider>
  );
  await screen.rerender(hidden(false));
  await screen.rerender(hidden(true));
  expect(said()).toEqual([]);

  jest.replaceProperty(Platform, 'OS', 'android');
  await screen.rerender(<Notice error>안드로이드 안내</Notice>);
  expect(said()).toEqual([]);
  expect(screen.getByRole('alert').props.accessibilityLiveRegion).toBe('polite');
});

test('SCR-28 shows the server text with its code while the stored session is restored', async () => {
  const code = `오류 코드 DB_503_NOT_READY · 요청 ID ${requestId}`;
  mockReply = () => refusal(503, 'DB_503_NOT_READY', '데이터베이스를 준비하고 있습니다.');
  await render(<App />);
  await screen.findByText('로그인 상태 확인');
  await waitFor(() => expect(alertText()).toBe(`데이터베이스를 준비하고 있습니다.\n${code}`));
  expect(screen.getByRole('button', { name: '로그아웃' })).toBeTruthy();

  mockReply = () =>
    new Response('<html>502</html>', { status: 502, headers: { 'Content-Type': 'text/html' } });
  await fireEvent.press(screen.getByRole('button', { name: '다시 확인' }));
  await waitFor(() =>
    expect(alertText()).toBe('서비스가 일시적으로 불안정합니다. 잠시 후 다시 시도해 주세요.'),
  );

  mockReply = signedIn;
  await fireEvent.press(screen.getByRole('button', { name: '다시 확인' }));
  await screen.findByText('test@example.invalid');
});
