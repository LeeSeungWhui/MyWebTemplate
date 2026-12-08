// @vitest-environment happy-dom
/**
 * 파일명: tests/inputIme.test.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 플랫폼별 IME 확정 Enter 중복 제출 회귀 검증
 */

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { Input } from '../src/components/Input';

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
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

function renderInput(): HTMLInputElement {
  act(() => root.render(<Input id="task" label="업무" value="한글" onValueChange={vi.fn()} />));
  const input = container.querySelector('input');
  if (!input) throw new Error('Missing rendered Input');
  input.focus();
  return input;
}

function press(input: HTMLInputElement, init: KeyboardEventInit): boolean {
  const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init });
  act(() => input.dispatchEvent(event));
  return event.defaultPrevented;
}

test.each([
  { platform: 'Linux', key: 'Process', initialBlocked: false },
  { platform: 'macOS Chrome', key: 'Enter', initialBlocked: true },
])('blocks only the forwarded IME Enter on $platform', ({ key, initialBlocked }) => {
  const input = renderInput();
  const clock = vi.spyOn(performance, 'now').mockReturnValue(1000);

  const blocked = press(input, { key, code: 'Enter', isComposing: true, keyCode: 229 });
  expect(blocked).toBe(initialBlocked);
  act(() => input.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true })));

  const enter = { key: 'Enter', code: 'Enter', keyCode: 13 };
  clock.mockReturnValue(1005);
  expect(press(input, enter)).toBe(true);
  clock.mockReturnValue(1006);
  expect(press(input, enter)).toBe(false);
});

test.each([13, 229])('allows search after releasing Enter/%i before compositionend', (keyCode) => {
  const input = renderInput();
  const clock = vi.spyOn(performance, 'now').mockReturnValue(1000);
  const enter = { key: 'Enter', code: 'Enter', keyCode: 13 };
  expect(press(input, { ...enter, keyCode, isComposing: true })).toBe(true);

  act(() => {
    input.dispatchEvent(new KeyboardEvent('keyup', { ...enter, bubbles: true }));
    input.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }));
  });
  clock.mockReturnValue(1005);
  expect(press(input, enter)).toBe(false);
});
