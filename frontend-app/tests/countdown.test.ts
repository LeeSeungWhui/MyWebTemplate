import { act, renderHook } from '@testing-library/react-native';
import { Failure } from '../src/lib/failure.ts';
import { useAction, useCountdown } from '../src/lib/hooks.ts';

afterEach(() => {
  jest.useRealTimers();
});

test('a 429 after two idle minutes shows 30 seconds on its first render and expires on time', async () => {
  jest.useFakeTimers();
  const rendered: number[] = [];
  const hook = await renderHook(
    (until: number) => {
      const remaining = useCountdown(until);
      rendered.push(remaining);
      return remaining;
    },
    { initialProps: 0 },
  );
  jest.advanceTimersByTime(120000);
  rendered.length = 0;
  await hook.rerender(Date.now() + 30000);
  expect(rendered[0]).toBe(30);
  await act(() => {
    jest.advanceTimersByTime(29000);
  });
  expect(hook.result.current).toBe(1);
  await act(() => {
    jest.advanceTimersByTime(1000);
  });
  expect(hook.result.current).toBe(0);
});

test('editing a password preserves the wait; switching accounts releases the submit action', async () => {
  jest.useFakeTimers();
  const { result } = await renderHook(useAction);
  const send = async () => {
    throw new Failure('요청이 많습니다.', { status: 429, retryAt: Date.now() + 30000 });
  };
  await act(() => result.current.submit(send));
  await act(() => result.current.clear());
  expect(result.current.seconds).toBe(30);
  expect(result.current.disabled).toBe(true);
  await act(() => result.current.clear(true));
  expect(result.current.error).toBeUndefined();
  expect(result.current.disabled).toBe(false);
  await act(() => result.current.submit(async () => '완료'));
  expect(result.current.notice).toBe('완료');
});
