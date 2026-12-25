// @vitest-environment happy-dom
/**
 * 파일명: tests/overlays.test.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 독립 Showcase 공용 UI의 접근성 및 동작 회귀 검증
 */

import { Alert } from '@myweb/ui/Alert';
import { AlertDialog } from '@myweb/ui/AlertDialog';
import { Badge } from '@myweb/ui/Badge';
import { Button } from '@myweb/ui/Button';
import { Card } from '@myweb/ui/Card';
import { Checkbox } from '@myweb/ui/Checkbox';
import { Confirm } from '@myweb/ui/Confirm';
import type { DrawerSide } from '@myweb/ui/DialogSurface';
import { Drawer } from '@myweb/ui/Drawer';
import { Dropdown } from '@myweb/ui/Dropdown';
import { Empty } from '@myweb/ui/Empty';
import { Icon } from '@myweb/ui/Icon';
import { Loading } from '@myweb/ui/Loading';
import { NumberInput } from '@myweb/ui/NumberInput';
import { Pagination } from '@myweb/ui/Pagination';
import { Skeleton } from '@myweb/ui/Skeleton';
import { Stat } from '@myweb/ui/Stat';
import { Switch } from '@myweb/ui/Switch';
import { Tab } from '@myweb/ui/Tab';
import { Textarea } from '@myweb/ui/Textarea';
import { Toast } from '@myweb/ui/Toast';
import { act, type ReactNode, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { getByLabel, getByRole, queryDescriptions } from '../../../tools/testQueries.ts';
import { CheckButton } from '../src/components/CheckButton.tsx';
import { Combobox } from '../src/components/Combobox.tsx';
import { Tooltip } from '../src/components/Tooltip.tsx';
import { AdminView } from '../src/routes/sample/admin/-view.tsx';

let container: HTMLDivElement;
let root: Root;

/** @description 각 테스트에 독립된 React 루트 구성 */
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

/** @description 루트와 이벤트를 해제하고 CSP 인라인 스타일 금지 검증 */
afterEach(() => {
  const hasInlineStyle = container.querySelector('[style]') !== null;
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
  expect(hasInlineStyle).toBe(false);
});

/** @description 현재 테스트의 화면 렌더링 */
function render(element: ReactNode): void {
  act(() => root.render(element));
}

/** @description 테스트에서 조작할 필수 DOM 요소 조회 */
function node<T extends HTMLElement>(selector: string): T {
  const element = container.querySelector<T>(selector);
  if (!element) throw new Error(`Missing rendered control ${selector}`);
  return element;
}

/** @description 클릭에 따른 React 상태 반영 */
function click(element: HTMLElement): void {
  act(() => element.click());
}

/** @description 클릭 전에 포인터가 눌린 DOM 요소 지정 */
function pointerDown(element: HTMLElement): void {
  act(() => element.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
}

/** @description 액션에 필요한 키 입력 전달 */
function press(element: HTMLElement, key: string): void {
  const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key });
  act(() => element.dispatchEvent(event));
}

test('renders status, error, named card, empty content, statistics and decorative symbols', () => {
  render(
    <>
      <Alert tone="error">연결 실패</Alert>
      <Card title="작업 현황">
        <Badge tone="success">정상</Badge>
        <Stat label="완료" value={15} hint="어제 9건" />
      </Card>
      <Empty title="결과 없음" description="다른 조건으로 검색해 주세요." />
      <Loading />
      <Alert tone="warning">다시 확인해 주세요.</Alert>
      <Skeleton />
      <Icon name="copy" label="복사" />
      <Icon name="menu" />
    </>,
  );
  const card = node('section[aria-labelledby]');
  expect(document.getElementById(card.getAttribute('aria-labelledby') ?? '')?.textContent).toBe('작업 현황');
  expect(card.querySelector('[data-tone="success"]')?.textContent).toBe('정상');
  expect(card.querySelector('dl')?.textContent).toBe('완료15어제 9건');
  expect(node('[role="alert"]').textContent).toBe('연결 실패');
  expect(node('[role="status"]').textContent).toBe('불러오는 중입니다.');
  expect(node('[role="status"][data-tone="warning"]').textContent).toBe('다시 확인해 주세요.');
  expect(node('div[aria-hidden="true"]').textContent).toBe('');
  expect(node('[role="img"][aria-label="복사"]').textContent).toBe('⧉');
  expect(node('[role="img"] + span[aria-hidden="true"]').textContent).toBe('☰');
  expect(container.textContent).toContain('결과 없음다른 조건으로 검색해 주세요.');
});

/** @description 제어 입력과 숫자·메모 레이블을 노출하는 예제 */
function ControlsExample() {
  const [checked, setChecked] = useState(false);
  const [enabled, setEnabled] = useState(true);
  const [number, setNumber] = useState('0.25');
  const [memo, setMemo] = useState('첫 줄\n둘째 줄');
  return (
    <>
      <Checkbox id="agree" label="동의" checked={checked} onValueChange={setChecked} />
      <Switch id="sound" label="소리" checked={enabled} onValueChange={setEnabled} />
      <NumberInput id="amount" label="값" value={number} onValueChange={setNumber} step="any" />
      <Textarea id="notes" label="메모" value={memo} error="메모 확인" onValueChange={setMemo} />
    </>
  );
}

test('preserves checkbox and switch interaction and native number and multiline input semantics', () => {
  render(<ControlsExample />);
  const checkbox = getByLabel(container, '동의');
  const toggle = getByRole<HTMLInputElement>(container, 'switch', '소리');
  expect(checkbox.checked).toBe(false);
  click(checkbox);
  expect(checkbox.checked).toBe(true);
  expect(toggle.getAttribute('aria-checked')).toBe('true');
  click(toggle);
  expect(toggle.getAttribute('aria-checked')).toBe('false');
  const amount = getByLabel(container, '값');
  expect(amount.labels?.[0]?.textContent).toBe('값');
  expect(amount.type).toBe('number');
  expect(amount.inputMode).toBe('decimal');
  expect(amount.value).toBe('0.25');
  const notes = getByLabel<HTMLTextAreaElement>(container, '메모');
  expect(notes.value).toBe('첫 줄\n둘째 줄');
  expect(notes.getAttribute('aria-invalid')).toBe('true');
  expect(queryDescriptions(notes).map((description) => description.textContent)).toEqual(['메모 확인']);
});

test('the check button toggles without adding a character to its label', () => {
  const onChange = vi.fn();
  render(<CheckButton label="관심 등록" checked={false} onChange={onChange} />);
  const button = node('button[aria-pressed="false"]');
  expect(button.textContent).toBe('관심 등록');
  expect(button.querySelector('[aria-hidden="true"]')?.textContent).toBe('');
  click(button);
  expect(onChange).toHaveBeenCalledWith(true);
  render(<CheckButton label="관심 등록" checked onChange={onChange} />);
  expect(button.getAttribute('aria-pressed')).toBe('true');
  expect(button.textContent).toBe('관심 등록');
  expect(button.querySelector('[aria-hidden="true"]')?.textContent).toBe('');
  click(button);
  expect(onChange).toHaveBeenLastCalledWith(false);
});

test('admin role buttons retain member names for assistive technology and expose updated details', () => {
  render(<AdminView />);
  const role = [...container.querySelectorAll<HTMLElement>('button[aria-pressed]')].find(
    (button) => button.textContent === '정한울 관리자',
  );
  if (!role) throw new Error('Missing member-specific role button');
  expect(role.textContent).toBe('정한울 관리자');
  expect(role.querySelector('[aria-hidden="true"]')?.textContent).toBe('');
  expect(role.getAttribute('aria-pressed')).toBe('false');
  click(role);
  expect(role.getAttribute('aria-pressed')).toBe('true');

  const opener = node('button[aria-label="정한울 상세"]');
  opener.focus();
  click(opener);
  const dialog = node<HTMLDialogElement>('dialog[open]');
  expect(dialog.querySelector('h2')?.textContent).toBe('구성원 상세');
  expect([...dialog.querySelectorAll('dl dt, dl dd')].map((item) => item.textContent)).toEqual([
    '이름',
    '정한울',
    '팀',
    '개발',
    '역할',
    '관리자',
  ]);
  click(node('dialog button[aria-label="닫기"]'));
  expect(dialog.open).toBe(false);
  expect(document.activeElement).toBe(opener);
});

test('an invalid combobox announces the field error and still selects a keyboard option', () => {
  const onValueChange = vi.fn();
  render(
    <Combobox
      label="담당 팀"
      value=""
      options={['개발', '기획']}
      error="팀을 선택해 주세요."
      onValueChange={onValueChange}
    />,
  );
  const input = node('input[role="combobox"]');
  const error = document.getElementById(input.getAttribute('aria-describedby') ?? '');
  expect(error?.textContent).toBe('팀을 선택해 주세요.');
  act(() => input.focus());
  // The list opens against the input box, so neither the label nor the error moves it.
  const box = document.getElementById(input.getAttribute('aria-controls') ?? '')?.closest('.relative');
  expect(box?.contains(input)).toBe(true);
  expect(box?.contains(error)).toBe(false);
  expect(box?.querySelector('label')).toBeNull();
  press(input, 'ArrowDown');
  const option = document.getElementById(input.getAttribute('aria-activedescendant') ?? '');
  expect(option?.textContent).toBe('개발');
  expect(option?.getAttribute('aria-selected')).toBe('true');
  press(input, 'Enter');
  expect(onValueChange).toHaveBeenCalledWith('개발');
  expect(input.getAttribute('aria-expanded')).toBe('false');
  expect(document.activeElement).toBe(input);
});

test('Escape keeps a focused tooltip dismissed even when the pointer enters after a scroll', () => {
  render(<Tooltip label="툴팁 도움말" text="저장 전에 내용을 확인하세요." />);
  const trigger = node('button');
  act(() => trigger.focus());
  const tooltip = node('[role="tooltip"]');
  expect(tooltip.hidden).toBe(false);
  press(trigger, 'Escape');
  expect(tooltip.hidden).toBe(true);
  expect(document.activeElement).toBe(trigger);
  act(() => trigger.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, relatedTarget: document.body })));
  expect(tooltip.hidden).toBe(true);
  act(() => trigger.blur());
  act(() => trigger.focus());
  expect(tooltip.hidden).toBe(false);
});

/** @description 사용자 제어 페이지 이동 예제 */
function PagesExample() {
  const [page, setPage] = useState(1);
  return <Pagination page={page} totalPages={2} onPageChange={setPage} />;
}

test('changes keyboard tab selection and prevents pagination past the end', () => {
  render(
    <>
      <Tab
        label="내역"
        items={[
          { id: 'today', label: '오늘', content: '당일 내역' },
          { id: 'week', label: '주간', content: '주간 내역' },
        ]}
      />
      <PagesExample />
    </>,
  );
  const selected = node('[role="tab"][aria-selected="true"]');
  selected.focus();
  press(selected, 'ArrowRight');
  expect(document.activeElement?.textContent).toBe('주간');
  const active = node('[role="tab"][aria-selected="true"]');
  expect(active.textContent).toBe('주간');
  expect(active.classList.contains('aria-selected:text-accent')).toBe(true);
  expect(selected.getAttribute('aria-selected')).toBe('false');
  expect(node('[role="tabpanel"]:not([hidden])').textContent).toBe('주간 내역');
  const [previous, next] = node('nav[aria-label="페이지 이동"]').querySelectorAll('button');
  expect(previous.disabled).toBe(true);
  click(next);
  expect(node('[aria-current="page"]').textContent).toBe('2 / 2 페이지');
  expect(next.disabled).toBe(true);
});

test('a pressed primary keeps its foreground while a pressed secondary gets the selected tint', () => {
  render(
    <>
      <Button type="button" aria-pressed>
        적용
      </Button>
      <Button type="button" tone="secondary" aria-pressed>
        다크
      </Button>
    </>,
  );
  const primary = node('[data-tone="primary"][aria-pressed="true"]');
  expect(primary.classList.contains('text-on-accent')).toBe(true);
  expect(primary.classList.contains('aria-pressed:text-accent')).toBe(false);
  const secondary = node('[data-tone="secondary"][aria-pressed="true"]');
  expect(secondary.classList.contains('aria-pressed:bg-accent-soft')).toBe(true);
  expect(secondary.classList.contains('aria-pressed:text-accent')).toBe(true);
});

test.each([
  { align: undefined, expected: 'left-0', opposite: 'right-0' },
  { align: 'right', expected: 'right-0', opposite: 'left-0' },
] as const)('aligns the open dropdown ($align) without adding text to its trigger', ({ align, expected, opposite }) => {
  render(
    <Dropdown
      {...(align ? { align } : {})}
      label="메뉴 열기"
      items={[{ id: 'edit', label: '편집', onSelect: vi.fn() }]}
    />,
  );
  const trigger = node('button[aria-haspopup="menu"]');
  expect(trigger.textContent).toBe('메뉴 열기');
  click(trigger);
  expect(trigger.getAttribute('aria-expanded')).toBe('true');
  const menu = node('[role="menu"]');
  expect(menu.classList.contains(expected)).toBe(true);
  expect(menu.classList.contains(opposite)).toBe(false);
  expect(menu.querySelector('button[role="menuitem"]')?.textContent).toBe('편집');
});

test('AlertDialog prioritizes acknowledgement and Confirm prioritizes the safe action', () => {
  const close = vi.fn();
  const confirm = vi.fn();
  render(<AlertDialog open message="처리됨" tone="warning" onClose={close} onConfirm={confirm} />);
  const alert = node<HTMLDialogElement>('dialog[open][role="alertdialog"]');
  const acknowledge = node('dialog button');
  expect(alert.querySelector('h2')?.textContent).toBe('알림');
  const alertMessage = node('dialog p');
  expect(alertMessage.id).not.toBe('');
  expect(alertMessage.textContent).toBe('처리됨');
  expect(alert.getAttribute('aria-describedby')).toBe(alertMessage.id);
  expect(alert.querySelector('[data-tone="warning"] [aria-hidden="true"]')?.textContent).toBe('!');
  expect(acknowledge.textContent).toBe('확인');
  expect(document.activeElement).toBe(acknowledge);
  pointerDown(alert);
  click(alert);
  expect(close).not.toHaveBeenCalled();
  click(acknowledge);
  expect(close).toHaveBeenCalledBefore(confirm);
  close.mockClear();
  confirm.mockClear();
  render(
    <Confirm
      open
      title="삭제 확인"
      message="삭제할까요?"
      tone="danger"
      cancelLabel="되돌아가기"
      confirmLabel="삭제"
      onClose={close}
      onConfirm={confirm}
    />,
  );
  const dialog = node('dialog[open][role="alertdialog"]');
  const confirmMessage = node('dialog p');
  expect(confirmMessage.id).not.toBe('');
  expect(confirmMessage.textContent).toBe('삭제할까요?');
  expect(dialog.getAttribute('aria-describedby')).toBe(confirmMessage.id);
  const [cancel, accept] = dialog.querySelectorAll('button');
  expect(cancel.textContent).toBe('되돌아가기');
  expect(accept.textContent).toBe('삭제');
  expect(accept.dataset.tone).toBe('danger');
  expect(document.activeElement).toBe(cancel);
  pointerDown(dialog);
  click(dialog);
  expect(close).not.toHaveBeenCalled();
  click(cancel);
  expect(close).toHaveBeenCalledTimes(1);
  expect(confirm).not.toHaveBeenCalled();
  click(accept);
  expect(confirm).toHaveBeenCalledTimes(1);
});

/** @description 제어 상태가 닫힌 후에도 동일 셸을 유지하는 드로어 예제 */
function DrawerExample({ side, onDismiss }: { side: DrawerSide; onDismiss?: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        펼치기
      </button>
      <Drawer
        open={open}
        title="상세 보기"
        side={side}
        collapseButton
        onClose={() => {
          onDismiss?.();
          setOpen(false);
        }}
      >
        <p>패널 내용</p>
      </Drawer>
    </>
  );
}

test.each(['right', 'left', 'top', 'bottom'] as const)(
  'Drawer %s has a shell that closes from its edge control and backdrop',
  (side) => {
    render(<DrawerExample side={side} />);
    const opener = node('button');
    opener.focus();
    click(opener);
    const dialog = node<HTMLDialogElement>('dialog[open]');
    const close = node('dialog button[aria-label="닫기"]');
    expect(dialog.dataset.side).toBe(side);
    expect(document.activeElement).toBe(close);
    click(node('dialog p'));
    expect(dialog.open).toBe(true);
    pointerDown(node('dialog p'));
    click(dialog);
    expect(dialog.open).toBe(true);
    pointerDown(dialog);
    click(dialog);
    expect(dialog.open).toBe(false);
    expect(dialog.querySelector('p')?.textContent).toBe('패널 내용');
    expect(document.activeElement).toBe(opener);
    click(opener);
    click(node('dialog button[aria-label="드로어 접기"]'));
    expect(container.querySelector('dialog[open]')).toBeNull();
    expect(document.activeElement).toBe(opener);
  },
);

test('A native Drawer close updates its parent without echoing an effect-driven close', () => {
  const dismissed = vi.fn();
  render(<DrawerExample side="right" onDismiss={dismissed} />);
  const opener = node('button');
  opener.focus();
  click(opener);
  const dialog = node<HTMLDialogElement>('dialog[open]');
  act(() => dialog.close());
  expect(dismissed).toHaveBeenCalledTimes(1);
  expect(document.activeElement).toBe(opener);
  click(opener);
  expect(dialog.open).toBe(true);
  act(() => dialog.dispatchEvent(new Event('close')));
  expect(dialog.open).toBe(true);
  expect(dismissed).toHaveBeenCalledTimes(1);
  click(node('dialog button[aria-label="닫기"]'));
  expect(dialog.open).toBe(false);
  expect(dismissed).toHaveBeenCalledTimes(2);
});

/** @description Escape와 닫기 버튼을 확인하는 토스트 예제 */
function ToastExample() {
  const [message, setMessage] = useState<string>();
  return (
    <>
      <button type="button" onClick={() => setMessage('변경이 저장되었습니다.')}>
        저장
      </button>
      <Toast message={message} tone="success" position="top-center" onClose={() => setMessage(undefined)} />
    </>
  );
}

test('Toast preserves focus until dismissal and puts its close button after the live message', () => {
  render(<ToastExample />);
  const opener = node('button');
  opener.focus();
  click(opener);
  expect(document.activeElement).toBe(opener);
  const status = node('[role="status"]');
  expect(status.textContent).toBe('변경이 저장되었습니다.');
  expect(status.parentElement?.dataset.position).toBe('top-center');
  expect(status.parentElement?.dataset.toastSurface).toBe('true');
  expect(node('[data-toast-surface]').classList.contains('z-30')).toBe(true);
  const close = node('[role="status"] + button[aria-label="닫기"]');
  close.focus();
  press(close, 'Escape');
  expect(container.querySelector('[role="status"]')).toBeNull();
  expect(document.activeElement).toBe(opener);
  click(opener);
  click(node('[role="status"] + button[aria-label="닫기"]'));
  expect(container.querySelector('[role="status"]')).toBeNull();
});

test.each(['top-left', 'top-center', 'top-right', 'bottom-left', 'bottom-center', 'bottom-right'] as const)(
  'Toast supports %s without inline styles',
  (position) => {
    render(<Toast message="알림" position={position} onClose={vi.fn()} />);
    expect(node('[data-toast-surface]').dataset.position).toBe(position);
  },
);
