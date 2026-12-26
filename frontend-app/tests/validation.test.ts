import { act, renderHook } from '@testing-library/react-native';
import { Alert, Platform } from 'react-native';
import { checkName } from '../src/features/auth/accountInput.ts';
import { checkAmount, checkTitle } from '../src/features/tasks/taskInput.ts';
import { useAction, useValidation } from '../src/lib/hooks.ts';

afterEach(() => {
  jest.restoreAllMocks();
});

test('native validation stops at the first invalid input and only focuses after confirmation', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const title = { current: { focus: jest.fn() } };
  const amount = { current: { focus: jest.fn() } };
  const submit = jest.fn();
  const { result } = await renderHook(() => {
    const action = useAction();
    const validate = useValidation();
    return {
      action,
      save: (rawTitle: string, rawAmount: string) =>
        action.submit(async () => {
          const nextTitle = validate(checkTitle(rawTitle), '제목을 확인하세요.', title);
          if (nextTitle === undefined) return;
          const nextAmount = validate(checkAmount(rawAmount), '금액을 확인하세요.', amount);
          if (nextAmount === undefined) return;
          submit(nextTitle, nextAmount);
        }),
    };
  });
  await act(() => result.current.save(' ', ' '));
  await act(() => result.current.save('업무', '0'));
  expect(alert).toHaveBeenCalledTimes(1);
  expect(alert).toHaveBeenCalledWith(
    '',
    '제목을 확인하세요.',
    [{ text: '확인', onPress: expect.any(Function) }],
    { cancelable: false },
  );
  expect(result.current.action.error).toBeUndefined();
  expect(result.current.action.notice).toBe('');
  expect(submit).not.toHaveBeenCalled();
  expect(title.current.focus).not.toHaveBeenCalled();
  alert.mock.calls[0]?.[2]?.[0]?.onPress?.();
  expect(title.current.focus).toHaveBeenCalledTimes(1);
  await act(() => result.current.save('업무', ' '));
  expect(alert).toHaveBeenCalledTimes(2);
  expect(alert.mock.calls[1]?.[1]).toBe('금액을 확인하세요.');
  expect(amount.current.focus).not.toHaveBeenCalled();
  alert.mock.calls[1]?.[2]?.[0]?.onPress?.();
  expect(amount.current.focus).toHaveBeenCalledTimes(1);
  await act(() => result.current.save(' 업무 ', ' 0 '));
  expect(submit).toHaveBeenCalledTimes(1);
  expect(submit).toHaveBeenCalledWith('업무', '0');
  expect(alert).toHaveBeenCalledTimes(2);
});

test('default message, omitted ref and unmounted or replaced inputs use the current ref at dismissal', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const { result } = await renderHook(useValidation);
  const original = { focus: jest.fn() };
  const replacement = { focus: jest.fn() };
  const ref: { current: { focus(): void } | null } = { current: original };
  result.current(checkName(''));
  expect(alert.mock.calls[0]?.[1]).toBe('입력 내용을 확인해 주세요.');
  alert.mock.calls[0]?.[2]?.[0]?.onPress?.();
  result.current(checkName(''), undefined, ref);
  ref.current = null;
  alert.mock.calls[1]?.[2]?.[0]?.onPress?.();
  ref.current = original;
  result.current(checkName(''), '이름', ref);
  ref.current = replacement;
  alert.mock.calls[2]?.[2]?.[0]?.onPress?.();
  expect(original.focus).not.toHaveBeenCalled();
  expect(replacement.focus).toHaveBeenCalledTimes(1);
  expect(result.current(checkName('  홍길동  '))).toBe('홍길동');
});

test('Expo Web uses the blocking browser confirmation before focus and never the native no-op', async () => {
  const nativeAlert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const os = Object.getOwnPropertyDescriptor(Platform, 'OS');
  const browserAlert = Object.getOwnPropertyDescriptor(window, 'alert');
  const events: string[] = [];
  const ref = { current: { focus: () => events.push('focus') } };
  const { result } = await renderHook(useValidation);
  try {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'web' });
    Object.defineProperty(window, 'alert', {
      configurable: true,
      value: (text: string) => events.push(text),
    });
    expect(result.current(checkAmount(''), '잘못된 금액', ref)).toBeUndefined();
    expect(result.current(checkAmount(' 2.5 '), '잘못된 금액', ref)).toBe('2.5');
    expect(events).toEqual(['잘못된 금액', 'focus']);
    expect(nativeAlert).not.toHaveBeenCalled();
  } finally {
    if (os) Object.defineProperty(Platform, 'OS', os);
    else Reflect.deleteProperty(Platform, 'OS');
    if (browserAlert) Object.defineProperty(window, 'alert', browserAlert);
    else Reflect.deleteProperty(window, 'alert');
  }
});
