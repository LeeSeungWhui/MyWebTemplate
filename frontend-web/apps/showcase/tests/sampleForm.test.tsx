// @vitest-environment happy-dom
/**
 * 파일명: tests/sampleForm.test.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-13
 * 설명: Showcase 업무 신청 화면의 검증·요약·첫 오류 포커스 회귀 검증
 */

import { ValidationHost } from '@myweb/ui/form/ValidationHost';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { FormView } from '../src/routes/sample/form/-view.tsx';

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() =>
    root.render(
      <ValidationHost>
        <FormView />
      </ValidationHost>,
    ),
  );
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** @description 식별자로 단일 요소 조회 */
const findNode = <T extends HTMLElement>(selector: string): T => {
  const element = container.querySelector<T>(selector);
  if (!element) throw new Error(`Missing rendered element ${selector}`);
  return element;
};

/** @description React 제어 입력에 새 문자열 값 전달 */
const changeValue = (control: HTMLInputElement | HTMLTextAreaElement, nextValue: string): void => {
  act(() => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(control), 'value')?.set?.call(control, nextValue);
    control.dispatchEvent(new InputEvent('input', { bubbles: true, data: nextValue }));
  });
};

/** @description 후보 목록에서 표시 문구가 일치하는 항목 클릭 */
const chooseOption = (optionLabel: string): void => {
  const optionButton = Array.from(container.querySelectorAll<HTMLButtonElement>('[role="option"]')).find(
    (option) => option.textContent === optionLabel,
  );
  if (!optionButton) throw new Error(`Missing option ${optionLabel}`);
  act(() => optionButton.click());
};

test('submits the parsed sample form and renders the Korean summary only after success', async () => {
  changeValue(findNode<HTMLInputElement>('#request-team'), '기획');
  chooseOption('기획');
  changeValue(findNode<HTMLInputElement>('#request-date'), '2026-12-12');
  changeValue(findNode<HTMLInputElement>('#request-time'), '13:30');
  act(() => findNode<HTMLButtonElement>('#request-reminder').click());
  await act(async () => {
    findNode<HTMLButtonElement>('button[type="submit"]').click();
    await Promise.resolve();
  });
  expect(container.textContent).toContain('데모 접수: 기획 · 2026-12-12 13:30 · 일반 · 리마인더');
});

test('rejects invalid calendar dates, non-minute times and a whitespace-only note with localized errors', async () => {
  changeValue(findNode<HTMLInputElement>('#request-team'), '기획');
  chooseOption('기획');
  changeValue(findNode<HTMLInputElement>('#request-date'), '2026-02-29');
  changeValue(findNode<HTMLInputElement>('#request-time'), '13:30:59');
  changeValue(findNode<HTMLTextAreaElement>('#request-note'), '   ');
  await act(async () => {
    findNode<HTMLButtonElement>('button[type="submit"]').click();
  });
  const validation = findNode<HTMLDialogElement>('dialog[open]');
  expect(validation.textContent).toContain('날짜를 입력해 주세요.');
  expect(validation.textContent).not.toMatch(/시간을 입력|메모를 입력/);
  expect(container.querySelector('[role="alert"]')).toBeNull();
  expect(findNode('#request-time-error').hidden).toBe(true);
  expect(findNode('#request-time-error').textContent).toContain('시간을 입력해 주세요.');
  expect(findNode('#request-note-error').textContent).toContain('신청 메모를 입력해 주세요.');
  act(() => {
    validation.dispatchEvent(new Event('cancel', { bubbles: true, cancelable: true }));
  });
  await vi.waitFor(() => expect(document.activeElement?.id).toBe('request-date'));
  expect(container.textContent).not.toContain('데모 접수:');
});

test('shows the validation alert and focuses the first invalid control', async () => {
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) =>
    Number(setTimeout(() => callback(performance.now()), 0)),
  );
  await act(async () => {
    findNode<HTMLButtonElement>('button[type="submit"]').click();
    await Promise.resolve();
  });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  const validation = findNode<HTMLDialogElement>('dialog[role="alertdialog"][open]');
  expect(validation.textContent).toContain('목록에서 팀을 선택해 주세요.');
  expect(validation.querySelectorAll('button')).toHaveLength(1);
  expect(container.querySelector('[role="alert"]')).toBeNull();
  expect(document.activeElement?.id).not.toBe('request-team');
  act(() => validation.querySelector('button')?.click());
  await vi.waitFor(() => expect(document.activeElement?.id).toBe('request-team'));
  expect(container.textContent).not.toContain('데모 접수:');
});

test('the focused custom combobox keeps submit ARIA through the alert until a valid selection', async () => {
  const team = findNode<HTMLInputElement>('#request-team');
  act(() => team.focus());
  await act(async () => {
    findNode<HTMLButtonElement>('button[type="submit"]').click();
  });
  const alert = findNode<HTMLDialogElement>('dialog[open]');
  expect(alert.textContent).toContain('목록에서 팀을 선택해 주세요.');
  expect(team.getAttribute('aria-invalid')).toBe('true');
  expect(team.getAttribute('aria-describedby')).toContain('request-team-error');
  act(() => alert.querySelector('button')?.click());
  await vi.waitFor(() => expect(document.activeElement).toBe(team));
  expect(team.getAttribute('aria-invalid')).toBe('true');
  changeValue(team, '기획');
  chooseOption('기획');
  expect(team.getAttribute('aria-invalid')).not.toBe('true');
  expect(container.querySelector('#request-team-error')).toBeNull();
});
