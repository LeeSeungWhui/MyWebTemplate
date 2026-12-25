// @vitest-environment happy-dom
/**
 * 파일명: tests/sampleForm.test.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: Showcase 업무 신청 화면의 검증·요약·첫 오류 포커스 회귀 검증
 */

import { ValidationHost } from '@myweb/ui/form/ValidationHost';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { getByLabel, getByRole, queryDescriptions } from '../../../tools/testQueries.ts';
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

/** @description 담당 팀 콤보박스 */
const teamInput = (): HTMLInputElement => getByRole<HTMLInputElement>(container, 'combobox', '담당 팀');

/** @description 제출 버튼 */
const submitButton = (): HTMLButtonElement => getByRole<HTMLButtonElement>(container, 'button', '데모 제출');

/** @description 입력에 연결된 설명 문구 */
const descriptionText = (control: Element): string =>
  queryDescriptions(control)
    .map((description) => description.textContent)
    .join(' ');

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
  changeValue(teamInput(), '기획');
  chooseOption('기획');
  changeValue(getByLabel(container, '희망 날짜'), '2026-12-12');
  changeValue(getByLabel(container, '희망 시간'), '13:30');
  act(() => getByRole(container, 'button', '리마인더 설정').click());
  await act(async () => {
    submitButton().click();
    await Promise.resolve();
  });
  expect(container.textContent).toContain('데모 접수: 기획 · 2026-12-12 13:30 · 일반 · 리마인더');
});

test('rejects invalid calendar dates, non-minute times and a whitespace-only note with localized errors', async () => {
  changeValue(teamInput(), '기획');
  chooseOption('기획');
  changeValue(getByLabel(container, '희망 날짜'), '2026-02-29');
  changeValue(getByLabel(container, '희망 시간'), '13:30:59');
  changeValue(getByLabel<HTMLTextAreaElement>(container, '신청 메모'), '   ');
  await act(async () => {
    submitButton().click();
  });
  const validation = getByRole<HTMLDialogElement>(document.body, 'alertdialog');
  expect(validation.textContent).toContain('날짜를 입력해 주세요.');
  expect(validation.textContent).not.toMatch(/시간을 입력|메모를 입력/);
  expect(container.querySelector('[role="alert"]')).toBeNull();
  const [timeError] = queryDescriptions(getByLabel(container, '희망 시간'));
  expect(timeError.hidden).toBe(true);
  expect(timeError.textContent).toContain('시간을 입력해 주세요.');
  expect(descriptionText(getByLabel(container, '신청 메모'))).toContain('신청 메모를 입력해 주세요.');
  act(() => {
    validation.dispatchEvent(new Event('cancel', { bubbles: true, cancelable: true }));
  });
  await vi.waitFor(() => expect(document.activeElement).toBe(getByLabel(container, '희망 날짜')));
  expect(container.textContent).not.toContain('데모 접수:');
});

test('shows the validation alert and focuses the first invalid control', async () => {
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) =>
    Number(setTimeout(() => callback(performance.now()), 0)),
  );
  await act(async () => {
    submitButton().click();
    await Promise.resolve();
  });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  const validation = getByRole<HTMLDialogElement>(document.body, 'alertdialog');
  expect(validation.textContent).toContain('목록에서 팀을 선택해 주세요.');
  expect(validation.querySelectorAll('button')).toHaveLength(1);
  expect(container.querySelector('[role="alert"]')).toBeNull();
  expect(document.activeElement).not.toBe(teamInput());
  act(() => validation.querySelector('button')?.click());
  await vi.waitFor(() => expect(document.activeElement).toBe(teamInput()));
  expect(container.textContent).not.toContain('데모 접수:');
});

test('the focused custom combobox keeps submit ARIA through the alert until a valid selection', async () => {
  const team = teamInput();
  act(() => team.focus());
  await act(async () => {
    submitButton().click();
  });
  const alert = getByRole<HTMLDialogElement>(document.body, 'alertdialog');
  expect(alert.textContent).toContain('목록에서 팀을 선택해 주세요.');
  expect(team.getAttribute('aria-invalid')).toBe('true');
  expect(descriptionText(team)).toContain('목록에서 팀을 선택해 주세요.');
  act(() => alert.querySelector('button')?.click());
  await vi.waitFor(() => expect(document.activeElement).toBe(team));
  expect(team.getAttribute('aria-invalid')).toBe('true');
  changeValue(team, '기획');
  chooseOption('기획');
  expect(team.getAttribute('aria-invalid')).not.toBe('true');
  expect(queryDescriptions(team)).toEqual([]);
  expect(team.closest('form')?.textContent).not.toContain('목록에서 팀을 선택해 주세요.');
});

test.each([
  ['', '메모', '시간을 입력해 주세요.', '희망 시간'],
  ['09:00', '  ', '신청 메모를 입력해 주세요.', '신청 메모'],
])('reports the first invalid schedule or note field (time "%s", note "%s")', async (time, note, message, label) => {
  changeValue(teamInput(), '기획');
  chooseOption('기획');
  changeValue(getByLabel(container, '희망 날짜'), '2026-12-12');
  changeValue(getByLabel(container, '희망 시간'), time);
  changeValue(getByLabel<HTMLTextAreaElement>(container, '신청 메모'), note);
  await act(async () => {
    submitButton().click();
  });
  const alert = getByRole(document.body, 'alertdialog');
  expect(alert.textContent).toContain(message);
  act(() => getByRole(alert, 'button', '확인').click());
  await vi.waitFor(() => expect(document.activeElement).toBe(getByLabel(container, label)));
  expect(container.textContent).not.toContain('데모 접수:');
});

test('summarizes an urgent request without a reminder and withdraws the summary on the next invalid submit', async () => {
  changeValue(teamInput(), '개발');
  chooseOption('개발');
  act(() => getByLabel(container, '긴급').click());
  changeValue(getByLabel(container, '희망 날짜'), '2026-12-31');
  changeValue(getByLabel(container, '희망 시간'), '09:05');
  await act(async () => {
    submitButton().click();
  });
  expect(container.textContent).toContain('데모 접수: 개발 · 2026-12-31 09:05 · 긴급');
  expect(container.textContent).not.toContain('긴급 · 리마인더');
  changeValue(getByLabel(container, '희망 날짜'), '');
  await act(async () => {
    submitButton().click();
  });
  expect(container.textContent).not.toContain('데모 접수:');
});
