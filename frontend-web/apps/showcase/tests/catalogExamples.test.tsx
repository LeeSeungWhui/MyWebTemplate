// @vitest-environment happy-dom
/**
 * 파일명: tests/catalogExamples.test.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 카탈로그 동작 예시를 눌렀을 때 방문자가 보는 결과 검증
 */

import { act, type ComponentType } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { getByLabel, getByRole, queryAllByRole } from '../../../tools/testQueries.ts';
import { AlertDocs } from '../src/features/catalog/AlertDocs.tsx';
import { BadgeDocs } from '../src/features/catalog/BadgeDocs.tsx';
import { ButtonDocs } from '../src/features/catalog/ButtonDocs.tsx';
import { CardDocs } from '../src/features/catalog/CardDocs.tsx';
import { CheckButtonDocs } from '../src/features/catalog/CheckButtonDocs.tsx';
import { CheckboxDocs } from '../src/features/catalog/CheckboxDocs.tsx';
import { ConfirmDocs } from '../src/features/catalog/ConfirmDocs.tsx';
import { DateTimeDocs } from '../src/features/catalog/DateTimeDocs.tsx';
import { DrawerDocs } from '../src/features/catalog/DrawerDocs.tsx';
import { DropdownDocs } from '../src/features/catalog/DropdownDocs.tsx';
import { EmptyDocs } from '../src/features/catalog/EmptyDocs.tsx';
import { IconDocs } from '../src/features/catalog/IconDocs.tsx';
import { InputDocs } from '../src/features/catalog/InputDocs.tsx';
import { LoadingDocs } from '../src/features/catalog/LoadingDocs.tsx';
import { ModalDocs } from '../src/features/catalog/ModalDocs.tsx';
import { NumberInputDocs } from '../src/features/catalog/NumberInputDocs.tsx';
import { PaginationDocs } from '../src/features/catalog/PaginationDocs.tsx';
import { RadioButtonDocs } from '../src/features/catalog/RadioButtonDocs.tsx';
import { SkeletonDocs } from '../src/features/catalog/SkeletonDocs.tsx';
import { StatDocs } from '../src/features/catalog/StatDocs.tsx';
import { SwitchDocs } from '../src/features/catalog/SwitchDocs.tsx';
import { TableDocs } from '../src/features/catalog/TableDocs.tsx';
import { TextareaDocs } from '../src/features/catalog/TextareaDocs.tsx';
import { ToastDocs } from '../src/features/catalog/ToastDocs.tsx';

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
  vi.unstubAllGlobals();
});

/** @description 예시 하나를 화면에 표시 */
const render = (Example: ComponentType): void => {
  act(() => root.render(<Example />));
};

/** @description 이름으로 찾은 버튼 누르기 */
const press = (name: string): void => {
  act(() => getByRole(container, 'button', name).click());
};

/** @description 레이블로 찾은 입력 누르기 */
const toggle = (label: string): void => {
  act(() => getByLabel(container, label).click());
};

/** @description 레이블로 찾은 입력에 새 값 전달 */
const type = (label: string, value: string): void => {
  const control = getByLabel(container, label);
  act(() => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(control), 'value')?.set?.call(control, value);
    control.dispatchEvent(new InputEvent('input', { bubbles: true, data: value }));
  });
};

/** @description 알림 영역의 문구 */
const statuses = (): string[] => queryAllByRole(container, 'status').map((status) => status.textContent ?? '');

test.each<[string, ComponentType, () => void, string]>([
  ['check button', CheckButtonDocs, () => press('관심 등록'), '관심 항목에 추가됨'],
  ['checkbox', CheckboxDocs, () => toggle('미리보기 수신에 동의'), '선택됨'],
  ['switch', SwitchDocs, () => act(() => getByRole(container, 'switch', '작업 리마인더').click()), '리마인더 꺼짐'],
  [
    'dropdown',
    DropdownDocs,
    () => {
      press('메뉴 열기');
      act(() => getByRole(container, 'menuitem', '검토 목록 선택').click());
    },
    '선택: 검토 목록 선택',
  ],
  ['pagination', PaginationDocs, () => press('다음'), '2 / 3 페이지'],
  ['button small', ButtonDocs, () => press('작은 버튼'), '보조 동작 선택'],
  ['button default', ButtonDocs, () => press('기본 버튼'), '기본 동작 선택'],
  ['button danger', ButtonDocs, () => press('큰 위험 버튼'), '위험 동작 선택'],
])('%s example announces the result of the action', (_name, Example, run, expected) => {
  render(Example);
  expect(statuses()).not.toContain(expected);
  run();
  expect(statuses()).toContain(expected);
});

test.each<[string, ComponentType, () => void, string]>([
  ['loading', LoadingDocs, () => press('로딩 상태 보기'), '로딩 표시가 꺼져 있습니다.'],
  ['skeleton', SkeletonDocs, () => press('스켈레톤 보기'), '업무 요약 콘텐츠가 표시됩니다.'],
  ['stat', StatDocs, () => press('월간 집계 보기'), '46이번 달 예시 합계'],
  ['table', TableDocs, () => press('빈 표 보기'), '표시할 항목이 없습니다.'],
  ['pagination', PaginationDocs, () => press('다음'), '2. 이번 주 작업 정리'],
  ['number input', NumberInputDocs, () => type('진행률 (%)', ''), '입력 원문: 빈 값'],
  ['textarea', TextareaDocs, () => type('여러 줄 메모', ''), '입력한 메모가 여기 표시됩니다.'],
  ['date', DateTimeDocs, () => type('예제 날짜', '2026-12-26'), '선택한 일정: 2026-12-26 · 시간 미정'],
  ['time', DateTimeDocs, () => type('예제 시간', '09:30'), '선택한 일정: 날짜 미정 · 09:30'],
  ['input', InputDocs, () => type('표시 이름', '김'), '두 글자 이상 입력해 주세요.'],
])('%s example replaces its preview after the action', (_name, Example, run, expected) => {
  render(Example);
  expect(container.textContent).not.toContain(expected);
  run();
  expect(container.textContent).toContain(expected);
});

test('input example clears its error once two characters are typed', () => {
  render(InputDocs);
  type('표시 이름', '김');
  expect(getByLabel(container, '표시 이름').getAttribute('aria-invalid')).toBe('true');
  type('표시 이름', '김업');
  expect(getByLabel(container, '표시 이름').hasAttribute('aria-invalid')).toBe(false);
  expect(container.textContent).toContain('입력 2 / 24자');
});

test('button example blocks the default button while the loading preview is on', () => {
  render(ButtonDocs);
  press('버튼 처리 중 미리보기');
  const buttons = queryAllByRole<HTMLButtonElement>(container, 'button');
  act(() => buttons[1].click());
  expect(buttons[1].disabled).toBe(true);
  expect(statuses()).toEqual(['아직 선택하지 않았습니다.']);
});

test('empty example restores the data and can apply the filter again', () => {
  render(EmptyDocs);
  press('필터 초기화');
  expect(statuses()).toEqual(['조건을 초기화해 예제 업무 1건을 표시했습니다.']);
  press('조건 다시 적용');
  expect(container.textContent).toContain('현재 필터의 결과 없음');
});

test('radio example keeps one channel selected', () => {
  render(RadioButtonDocs);
  toggle('화면 알림');
  expect([getByLabel(container, '이메일 알림').checked, getByLabel(container, '화면 알림').checked]).toEqual([
    false,
    true,
  ]);
});

test('badge example shows the label and color of the chosen state', () => {
  render(BadgeDocs);
  press('오류 상태');
  expect(container.querySelector('span[data-tone="error"]')?.textContent).toBe('오류');
  expect(getByRole(container, 'button', '오류 상태').getAttribute('aria-pressed')).toBe('true');
});

test('icon example renames the preview after another symbol is chosen', () => {
  render(IconDocs);
  expect(getByRole(container, 'img').textContent).toBe('✓');
  press('경고 기호');
  expect(getByRole(container, 'img').getAttribute('aria-label')).toBe('경고 기호');
  expect(getByRole(container, 'img').textContent).toBe('!');
});

test('card example reveals and hides the handover details', () => {
  render(CardDocs);
  const opener = getByRole(container, 'button', '인수인계 세부 내용');
  const details = document.getElementById(opener.getAttribute('aria-controls') ?? '');
  expect(details?.hidden).toBe(true);
  act(() => opener.click());
  expect(details?.hidden).toBe(false);
  expect(opener.getAttribute('aria-expanded')).toBe('true');
  act(() => opener.click());
  expect(details?.hidden).toBe(true);
});

test.each([
  ['알림 팝업 열기', 'info'],
  ['성공 알림 열기', 'success'],
  ['경고 알림 열기', 'warning'],
  ['오류 알림 열기', 'error'],
])('alert example "%s" records the %s acknowledgement only after confirming', (opener, tone) => {
  render(AlertDocs);
  press(opener);
  const dialog = getByRole(container, 'alertdialog');
  expect(dialog.querySelector('[data-tone]')?.getAttribute('data-tone')).toBe(tone);
  expect(container.textContent).not.toContain('확인 콜백 기록:');
  act(() => getByRole(dialog, 'button', '확인').click());
  expect(queryAllByRole(container, 'alertdialog')).toEqual([]);
  expect(container.textContent).toContain(`확인 콜백 기록: ${tone}`);
});

test.each([
  ['확인창 열기', 'info', 'info'],
  ['경고 확인창 열기', 'warning', 'warning'],
  ['위험 확인창 열기', 'danger', 'error'],
])('confirm example "%s" shows the %s tone and acts only on confirm', (opener, tone, iconTone) => {
  render(ConfirmDocs);
  press(opener);
  expect(getByRole(container, 'alertdialog').querySelector('[data-tone]')?.getAttribute('data-tone')).toBe(iconTone);
  act(() => getByRole(container, 'button', '취소').click());
  expect(queryAllByRole(container, 'alertdialog')).toEqual([]);
  expect(statuses()).toEqual([]);
  press(opener);
  act(() => getByRole(getByRole(container, 'alertdialog'), 'button', '확인').click());
  expect(statuses()).toEqual([`${tone} 동작을 확인했습니다.`]);
});

test.each([
  ['드로어 열기', 'right', '기본 오른쪽 드로어', 0],
  ['오른쪽 드로어', 'right', '오른쪽 드로어', 1],
  ['왼쪽 드로어', 'left', '왼쪽 드로어', 1],
  ['위쪽 드로어', 'top', '위쪽 드로어', 1],
  ['아래쪽 드로어', 'bottom', '아래쪽 드로어', 1],
])('drawer example "%s" opens from the %s edge and closes', (opener, side, description, collapseCount) => {
  render(DrawerDocs);
  press(opener);
  const dialog = getByRole(container, 'dialog');
  expect(dialog.dataset.side).toBe(side);
  expect(dialog.querySelector('p')?.textContent).toContain(`${description}입니다.`);
  expect(queryAllByRole(dialog, 'button', '드로어 접기')).toHaveLength(collapseCount);
  act(() => getByRole(dialog, 'button', '닫기').click());
  expect(queryAllByRole(container, 'dialog')).toEqual([]);
});

test.each([
  ['모달 열기', '기본 (md)', 'max-w-[30rem]'],
  ['작은 모달 열기', 'sm', 'max-w-[22.5rem]'],
  ['중간 모달 열기', 'md', 'max-w-[30rem]'],
  ['큰 모달 열기', 'lg', 'max-w-[40rem]'],
])('modal example "%s" opens at size %s and closes', (opener, size, widthClass) => {
  render(ModalDocs);
  press(opener);
  const dialog = getByRole(container, 'dialog');
  expect(dialog.querySelector('p')?.textContent).toContain(`현재 크기: ${size}.`);
  // 크기를 드러내는 속성이 없어 폭 제한 클래스가 유일한 관찰 지점이다.
  expect(dialog.classList.contains(widthClass)).toBe(true);
  act(() => getByRole(dialog, 'button', '닫기').click());
  expect(queryAllByRole(container, 'dialog')).toEqual([]);
});

test.each([
  ['토스트 열기', '데모 알림을 표시했습니다.', 'info'],
  ['성공 토스트', '변경 내용을 확인했습니다.', 'success'],
  ['경고 토스트', '변경 전에 검토해 주세요.', 'warning'],
  ['오류 토스트', '오류 상태 미리보기입니다.', 'error'],
])('toast example "%s" shows its message in its tone until dismissed', (opener, message, tone) => {
  render(ToastDocs);
  press(opener);
  expect(statuses()).toEqual([message]);
  expect(container.querySelector('[data-toast-surface] [data-tone]')?.getAttribute('data-tone')).toBe(tone);
  press('닫기');
  expect(statuses()).toEqual([]);
});

test('toast example moves the open toast to the selected position and keeps one message', () => {
  render(ToastDocs);
  press('토스트 열기');
  const position = (): string | undefined =>
    getByRole(container, 'status').closest<HTMLElement>('[data-position]')?.dataset.position;
  expect(position()).toBe('bottom-right');
  const select = getByLabel<HTMLSelectElement>(container, '토스트 표시 위치');
  act(() => {
    select.value = 'top-left';
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
  expect(position()).toBe('top-left');
  press('오류 토스트');
  expect(statuses()).toEqual(['오류 상태 미리보기입니다.']);
  expect(position()).toBe('top-left');
});
