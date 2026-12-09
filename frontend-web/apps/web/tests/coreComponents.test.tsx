// @vitest-environment happy-dom
/**
 * 파일명: tests/coreComponents.test.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: Lean Core 컴포넌트의 접근성 및 입력 상호작용 검사
 */

import { act, type ReactNode, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { Alert } from '../src/components/Alert';
import { AlertDialog } from '../src/components/AlertDialog';
import { Badge } from '../src/components/Badge';
import { Button } from '../src/components/Button';
import { Card } from '../src/components/Card';
import { Checkbox } from '../src/components/Checkbox';
import { Confirm } from '../src/components/Confirm';
import type { DrawerSide } from '../src/components/DialogSurface';
import { Drawer } from '../src/components/Drawer';
import { Dropdown } from '../src/components/Dropdown';
import { Empty } from '../src/components/Empty';
import { Icon } from '../src/components/Icon';
import { Input } from '../src/components/Input';
import { Loading } from '../src/components/Loading';
import { Modal } from '../src/components/Modal';
import { NumberInput } from '../src/components/NumberInput';
import { Pagination } from '../src/components/Pagination';
import { Select } from '../src/components/Select';
import { Skeleton } from '../src/components/Skeleton';
import { Stat } from '../src/components/Stat';
import { Switch } from '../src/components/Switch';
import { Tab } from '../src/components/Tab';
import { Textarea } from '../src/components/Textarea';
import { Toast } from '../src/components/Toast';
import { bind } from '../src/lib/easy/bind';
import { useEasyObjRef } from '../src/lib/easy/useEasyObjRef';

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

function render(node: ReactNode): void {
  act(() => root.render(node));
}
function node<T extends HTMLElement>(query: string): T {
  const element = container.querySelector<T>(query);
  if (!element) throw new Error(`Missing rendered control ${query}`);
  return element;
}
function click(element: HTMLElement): void {
  act(() => element.click());
}

/** @description 클릭 전에 포인터가 눌린 DOM 요소 지정 */
function pointerDown(element: HTMLElement): void {
  act(() => element.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
}

function press(
  element: HTMLElement,
  key: string,
  { timeStamp, ...init }: KeyboardEventInit & { timeStamp?: number } = {},
): KeyboardEvent {
  const event = new KeyboardEvent('keydown', {
    key,
    bubbles: true,
    cancelable: true,
    ...init,
  });
  if (timeStamp !== undefined) Object.defineProperty(event, 'timeStamp', { value: timeStamp });
  act(() => element.dispatchEvent(event));
  return event;
}

function endComposition(input: HTMLInputElement, timeStamp: number): CompositionEvent {
  const event = new CompositionEvent('compositionend', { bubbles: true, data: '한글' });
  Object.defineProperty(event, 'timeStamp', { value: timeStamp });
  act(() => input.dispatchEvent(event));
  return event;
}

function Controls() {
  const [ui, uiRef] = useEasyObjRef(() => ({
    text: '',
    memo: '',
    number: '',
    selection: 'A',
    checked: false,
    enabled: false,
  }));
  return (
    <>
      <Input
        id="word"
        label="단어"
        error="값을 입력해 주세요."
        aria-describedby="word-hint"
        {...bind(ui, () => uiRef, 'text')}
      />
      <Textarea
        id="memo"
        label="메모"
        error="메모 오류"
        aria-describedby="memo-hint"
        {...bind(ui, () => uiRef, 'memo')}
      />
      <NumberInput
        id="number"
        label="숫자"
        min={0}
        step="any"
        {...bind(ui, () => uiRef, 'number')}
      />
      <Select
        id="select"
        label="선택"
        error="선택 오류"
        aria-describedby="select-hint"
        options={[
          { value: 'A', label: '첫째' },
          { value: 'B', label: '둘째' },
        ]}
        {...bind(ui, () => uiRef, 'selection')}
      />
      <Checkbox
        id="check"
        label="약관 동의"
        checked={ui.checked}
        onValueChange={bind(ui, () => uiRef, 'checked').onValueChange}
      />
      <Switch
        id="switch"
        label="알림 수신"
        checked={ui.enabled}
        onValueChange={bind(ui, () => uiRef, 'enabled').onValueChange}
      />
      <output>
        {[ui.text, ui.memo, ui.number, ui.selection, ui.checked, ui.enabled].join('|')}
      </output>
    </>
  );
}

function changeValue(control: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  act(() => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(control), 'value')?.set?.call(
      control,
      value,
    );
    control.dispatchEvent(
      new InputEvent('input', { bubbles: true, data: value, isComposing: true }),
    );
  });
}

test('all six inputs bind across rerenders, expose labels and preserve Korean composition', () => {
  render(<Controls />);
  const input = node<HTMLInputElement>('#word');
  expect(input.labels?.[0].textContent).toBe('단어');
  expect(input.getAttribute('aria-describedby')).toBe('word-hint word-error');
  expect(document.getElementById('word-error')?.textContent).toBe('값을 입력해 주세요.');
  expect(node('#memo').getAttribute('aria-describedby')).toBe('memo-hint memo-error');
  expect(node('#select').getAttribute('aria-describedby')).toBe('select-hint select-error');
  input.focus();
  changeValue(input, '한');
  expect(node('output').textContent).toMatch(/^한\|/);
  expect(press(input, 'Enter', { isComposing: true }).defaultPrevented).toBe(true);
  expect(press(input, 'Enter', { keyCode: 229 }).defaultPrevented).toBe(true);
  expect(press(input, 'Enter').defaultPrevented).toBe(false);
  changeValue(input, '한글');
  expect(document.activeElement).toBe(input);
  const memo = node<HTMLTextAreaElement>('#memo');
  changeValue(memo, '한글\n두 줄');
  changeValue(node<HTMLInputElement>('#number'), '42.5');
  const select = node<HTMLSelectElement>('#select');
  act(() => {
    select.value = 'B';
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
  click(node('#check'));
  click(node('#switch'));
  expect(node('output').textContent).toBe('한글|한글\n두 줄|42.5|B|true|true');
  expect(node<HTMLInputElement>('[role="switch"]').checked).toBe(true);
});

test('Input blocks only the commit Enter when the X11 key timestamp precedes compositionend', () => {
  const onCompositionEnd = vi.fn();
  render(
    <Input
      id="task"
      label="업무"
      value="한글"
      onValueChange={vi.fn()}
      onCompositionEnd={onCompositionEnd}
    />,
  );
  const input = node<HTMLInputElement>('#task');
  input.focus();
  const clock = vi.spyOn(performance, 'now').mockReturnValue(38041.4);
  const processEnter = press(input, 'Process', {
    code: 'Enter',
    isComposing: true,
    keyCode: 229,
    timeStamp: 38038.2,
  });
  expect(processEnter.defaultPrevented).toBe(false);
  clock.mockReturnValue(38042.5);
  const compositionEnd = endComposition(input, 38042.4);

  expect(onCompositionEnd).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ nativeEvent: compositionEnd }),
  );
  clock.mockReturnValue(38042.9);
  expect(
    press(input, 'Enter', { code: 'Enter', keyCode: 13, timeStamp: 38038.2 }).defaultPrevented,
  ).toBe(true);
  clock.mockReturnValue(38043.9);
  expect(
    press(input, 'Enter', { code: 'Enter', keyCode: 13, timeStamp: 38043.8 }).defaultPrevented,
  ).toBe(false);
});

test('Input blocks only the forwarded Enter after macOS Chrome IME Enter/229', () => {
  render(<Input id="task" label="업무" value="한글" onValueChange={vi.fn()} />);
  const input = node<HTMLInputElement>('#task');
  input.focus();
  const clock = vi.spyOn(performance, 'now').mockReturnValue(1000);
  const imeEnter = press(input, 'Enter', { code: 'Enter', isComposing: true, keyCode: 229 });
  expect(imeEnter.defaultPrevented).toBe(true);
  endComposition(input, 1000);

  const enter = { code: 'Enter', keyCode: 13 };
  clock.mockReturnValue(1005);
  expect(press(input, 'Enter', enter).defaultPrevented).toBe(true);
  clock.mockReturnValue(1006);
  expect(press(input, 'Enter', enter).defaultPrevented).toBe(false);
});

test.each([
  { elapsed: 0, blocked: true },
  { elapsed: 79, blocked: true },
  { elapsed: 80, blocked: false },
])('Input applies the IME grace window at $elapsed ms', ({ elapsed, blocked }) => {
  render(<Input id="task" label="업무" value="한글" onValueChange={vi.fn()} />);
  const input = node<HTMLInputElement>('#task');
  input.focus();
  const clock = vi.spyOn(performance, 'now').mockReturnValue(1000);
  press(input, 'Process', { code: 'Enter', isComposing: true, keyCode: 229 });
  endComposition(input, 1000);

  clock.mockReturnValue(1000 + elapsed);
  expect(press(input, 'Enter', { code: 'Enter', keyCode: 13 }).defaultPrevented).toBe(blocked);
});

test.each([
  { method: 'direct text insertion', code: undefined },
  { method: 'space confirmation', code: 'Space' },
])('Input allows an immediate search Enter after $method', ({ code }) => {
  render(<Input id="task" label="업무" value="한글" onValueChange={vi.fn()} />);
  const input = node<HTMLInputElement>('#task');
  input.focus();
  const clock = vi.spyOn(performance, 'now').mockReturnValue(1000);
  if (code) press(input, 'Process', { code, isComposing: true, keyCode: 229 });
  endComposition(input, 1000);

  clock.mockReturnValue(1005);
  expect(press(input, 'Enter', { code: 'Enter', keyCode: 13 }).defaultPrevented).toBe(false);
});

test.each([
  { keyCode: 13, released: true },
  { keyCode: 13, released: false },
  { keyCode: 229, released: true },
])('Input allows search after Enter/$keyCode (keyup: $released)', ({ keyCode, released }) => {
  const onKeyUp = vi.fn();
  render(<Input id="task" label="업무" value="한글" onValueChange={vi.fn()} onKeyUp={onKeyUp} />);
  const input = node<HTMLInputElement>('#task');
  input.focus();
  const clock = vi.spyOn(performance, 'now').mockReturnValue(1000);
  const enter = { code: 'Enter', keyCode: 13 };
  const composingEnter = press(input, 'Enter', { ...enter, keyCode, isComposing: true });
  expect(composingEnter.defaultPrevented).toBe(true);

  if (released) {
    const keyup = new KeyboardEvent('keyup', { ...enter, key: 'Enter', bubbles: true });
    act(() => input.dispatchEvent(keyup));
    expect(onKeyUp).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ nativeEvent: keyup }),
    );
  }

  endComposition(input, 1000);
  clock.mockReturnValue(1005);
  expect(press(input, 'Enter', enter).defaultPrevented).toBe(false);
});

test('Button prevents disabled submission and delegates enabled submission', () => {
  const submit = vi.fn((event) => event.preventDefault());
  render(
    <form onSubmit={submit}>
      <Button type="submit" disabled>
        금지
      </Button>
      <Button type="submit" size="sm" tone="danger" loading>
        삭제
      </Button>
      <Button type="submit">제출</Button>
    </form>,
  );
  click(node('button[disabled]'));
  const pending = node<HTMLButtonElement>('button[aria-busy="true"]');
  expect(pending.disabled).toBe(true);
  expect(pending.textContent).toBe('처리 중');
  click(pending);
  expect(submit).not.toHaveBeenCalled();
  click(node('button:not([disabled])'));
  expect(submit).toHaveBeenCalledTimes(1);
});

test('pressed buttons keep primary foreground and use the selected treatment only for secondary', () => {
  render(
    <>
      <Button type="button" aria-pressed>
        고정
      </Button>
      <Button type="button" tone="secondary" aria-pressed>
        라이트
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

test('a long task title keeps its wrapping utilities without a default nowrap override', () => {
  const title = '최대길이업무제목'.repeat(25);
  render(
    <Button
      type="button"
      className="min-w-0 flex-1 justify-start text-left wrap-anywhere break-keep"
    >
      {title}
    </Button>,
  );
  const button = node('button');
  expect(button.textContent).toBe(title);
  expect(button.classList.contains('wrap-anywhere')).toBe(true);
  expect(button.classList.contains('break-keep')).toBe(true);
  expect(button.classList.contains('whitespace-nowrap')).toBe(false);
});

test('Icon, Alert, Loading, Skeleton, Card, Badge, Empty and Stat expose the intended content', () => {
  render(
    <>
      <Icon name="info" label="도움말" />
      <Icon name="check" />
      <Loading label="계정 확인 중" />
      <Alert tone="error">확인 실패</Alert>
      <Card title="이번 달">
        <Badge tone="success">정상</Badge>
        <Stat label="처리" value={15} hint="지난달 12건" />
      </Card>
      <Empty title="검색 결과 없음" description="검색어를 바꿔 주세요.">
        <Button type="button">초기화</Button>
      </Empty>
      <Skeleton />
    </>,
  );
  expect(node('[role="img"]').getAttribute('aria-label')).toBe('도움말');
  expect(node('[role="status"]').textContent).toBe('계정 확인 중');
  expect(node('[role="alert"]').textContent).toBe('확인 실패');
  const card = node('section[aria-labelledby]');
  expect(document.getElementById(card.getAttribute('aria-labelledby') ?? '')?.textContent).toBe(
    '이번 달',
  );
  expect(card.querySelector('[data-tone="success"]')?.textContent).toBe('정상');
  expect(card.querySelector('dl')?.textContent).toMatch(/처리15지난달 12건/);
  expect(node('button').parentElement?.textContent).toContain(
    '검색 결과 없음검색어를 바꿔 주세요.',
  );
  expect(node('div[aria-hidden="true"]').textContent).toBe('');
});

test('Tab updates selection, hides the previous panel and moves roving focus by key', () => {
  render(
    <Tab
      label="업무 보기"
      items={[
        { id: 'first', label: '목록', content: '목록 본문' },
        { id: 'second', label: '통계', content: '통계 본문' },
      ]}
    />,
  );
  node('[role="tab"][aria-selected="true"]').focus();
  press(node('[role="tab"][aria-selected="true"]'), 'ArrowRight');
  expect(document.activeElement?.textContent).toBe('통계');
  const selected = node('[role="tab"][aria-selected="true"]');
  expect(selected.classList.contains('aria-selected:border-accent')).toBe(true);
  expect(selected.tabIndex).toBe(0);
  expect(node('[role="tab"][aria-selected="false"]').tabIndex).toBe(-1);
  expect(node('[role="tabpanel"]:not([hidden])').textContent).toBe('통계 본문');
  press(node('[role="tab"][aria-selected="true"]'), 'Home');
  expect(document.activeElement?.textContent).toBe('목록');
  expect(node('[role="tabpanel"][hidden]').textContent).toBe('통계 본문');
});

function PageExample() {
  const [page, setPage] = useState(1);
  return <Pagination page={page} totalPages={2} onPageChange={setPage} />;
}

test('Pagination cannot leave either edge and announces the active page', () => {
  render(<PageExample />);
  const [previous, next] = container.querySelectorAll('button');
  expect(previous.disabled).toBe(true);
  click(next);
  expect(next.disabled).toBe(true);
  expect(node('[aria-current="page"]').textContent).toBe('2 / 2 페이지');
  click(previous);
  expect(node('[role="status"]').textContent).toBe('1 / 2 페이지');
});

/** @description 대화상자의 모든 열기·닫기 경로를 노출하는 제어 예제 */
function OverlayExample({
  kind,
  confirmed,
  side,
  closeOnBackdrop,
  onDismiss,
}: {
  kind: 'modal' | 'drawer' | 'confirm' | 'alert';
  confirmed: () => void;
  side?: DrawerSide;
  closeOnBackdrop?: boolean;
  onDismiss?: () => void;
}) {
  const [open, setOpen] = useState(false);
  /** @description 제어 열림 상태 해제 */
  function onClose(): void {
    onDismiss?.();
    setOpen(false);
  }
  const props = { open, title: '대화 제목', onClose };
  return (
    <>
      <Button type="button" onClick={() => setOpen(true)}>
        열기
      </Button>
      {kind === 'modal' && (
        <Modal {...props} closeOnBackdrop={closeOnBackdrop}>
          <input aria-label="초안" defaultValue="초안" />
        </Modal>
      )}
      {kind === 'drawer' && (
        <Drawer {...props} side={side} collapseButton closeOnBackdrop={closeOnBackdrop}>
          <p>본문</p>
        </Drawer>
      )}
      {kind === 'confirm' && <Confirm {...props} message="검토해 주세요." onConfirm={confirmed} />}
      {kind === 'alert' && (
        <AlertDialog open={open} message="처리했습니다." onClose={onClose} onConfirm={confirmed} />
      )}
    </>
  );
}

test.each(['modal', 'drawer'] as const)(
  '%s stays mounted during close and restores focus from Escape and its header control',
  (kind) => {
    render(<OverlayExample kind={kind} confirmed={vi.fn()} />);
    const opener = node('button');
    const dialog = node<HTMLDialogElement>('dialog');
    const close = node('dialog button[aria-label="닫기"]');
    expect(dialog.open).toBe(false);
    opener.focus();
    click(opener);
    expect(dialog.open).toBe(true);
    expect(document.activeElement).toBe(close);
    const cancel = new Event('cancel', { bubbles: true, cancelable: true });
    act(() => dialog.dispatchEvent(cancel));
    expect(cancel.defaultPrevented).toBe(true);
    expect(dialog.open).toBe(false);
    expect(document.activeElement).toBe(opener);
    click(opener);
    click(close);
    expect(container.querySelector('dialog[open]')).toBeNull();
    expect(container.querySelector('dialog')).toBe(dialog);
    expect(document.activeElement).toBe(opener);
  },
);

test('Modal ignores a drag from its input to the backdrop but closes on a backdrop click', () => {
  render(<OverlayExample kind="modal" confirmed={vi.fn()} />);
  click(node('button'));
  const dialog = node<HTMLDialogElement>('dialog[open]');
  pointerDown(node('dialog input'));
  click(dialog);
  expect(dialog.open).toBe(true);
  pointerDown(dialog);
  click(dialog);
  expect(dialog.open).toBe(false);
});

test('A native Modal close updates its parent without echoing an effect-driven close', () => {
  const dismissed = vi.fn();
  render(<OverlayExample kind="modal" confirmed={vi.fn()} onDismiss={dismissed} />);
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

test('Modal retains its form draft and respects backdrop opt-out', () => {
  render(<OverlayExample kind="modal" closeOnBackdrop={false} confirmed={vi.fn()} />);
  const opener = node('button');
  const dialog = node<HTMLDialogElement>('dialog');
  click(opener);
  const draft = node<HTMLInputElement>('dialog input');
  draft.value = '수정한 초안';
  click(draft);
  pointerDown(dialog);
  click(dialog);
  expect(dialog.open).toBe(true);
  click(node('dialog button[aria-label="닫기"]'));
  expect(dialog.open).toBe(false);
  expect(dialog.contains(draft)).toBe(true);
  click(opener);
  expect(node<HTMLInputElement>('dialog[open] input').value).toBe('수정한 초안');
});

test.each(['left', 'right', 'top', 'bottom'] as const)(
  'Drawer %s closes from its backdrop or collapse control, but not its body',
  (side) => {
    render(<OverlayExample kind="drawer" side={side} confirmed={vi.fn()} />);
    const opener = node('button');
    opener.focus();
    click(opener);
    const dialog = node<HTMLDialogElement>('dialog[open]');
    expect(dialog.dataset.side).toBe(side);
    click(node('dialog p'));
    expect(dialog.open).toBe(true);
    pointerDown(dialog);
    click(dialog);
    expect(dialog.open).toBe(false);
    expect(document.activeElement).toBe(opener);
    click(opener);
    click(node('dialog button[aria-label="드로어 접기"]'));
    expect(dialog.open).toBe(false);
    expect(document.activeElement).toBe(opener);
  },
);

test('Unmounting an open Drawer restores focus without an explicit close action', () => {
  const closed = vi.fn();
  render([
    <button type="button" key="opener">
      열기
    </button>,
  ]);
  const opener = node('button');
  opener.focus();
  render([
    <button type="button" key="opener">
      열기
    </button>,
    <Drawer open title="작업" onClose={closed} key="drawer">
      본문
    </Drawer>,
  ]);
  const dialog = node<HTMLDialogElement>('dialog[open]');
  expect(document.activeElement?.getAttribute('aria-label')).toBe('닫기');
  render([
    <button type="button" key="opener">
      열기
    </button>,
  ]);
  expect(dialog.open).toBe(false);
  expect(document.activeElement).toBe(opener);
  expect(closed).not.toHaveBeenCalled();
});

test('Confirm focuses cancel, ignores its backdrop, and confirms only from the footer action', () => {
  const confirmed = vi.fn();
  render(<OverlayExample kind="confirm" confirmed={confirmed} />);
  const opener = node('button');
  opener.focus();
  click(opener);
  const dialog = node<HTMLDialogElement>('dialog[open][role="alertdialog"]');
  const message = node('dialog p');
  expect(message.id).not.toBe('');
  expect(message.textContent).toBe('검토해 주세요.');
  expect(dialog.getAttribute('aria-describedby')).toBe(message.id);
  const [cancel, confirm] = dialog.querySelectorAll('button');
  expect(dialog.querySelector('[aria-label="닫기"]')).toBeNull();
  expect(cancel.textContent).toBe('취소');
  expect(confirm.textContent).toBe('확인');
  expect(document.activeElement).toBe(cancel);
  pointerDown(dialog);
  click(dialog);
  expect(dialog.open).toBe(true);
  click(cancel);
  expect(dialog.open).toBe(false);
  expect(confirmed).not.toHaveBeenCalled();
  click(opener);
  click(confirm);
  expect(dialog.open).toBe(false);
  expect(confirmed).toHaveBeenCalledTimes(1);
  expect(document.activeElement).toBe(opener);
});

test('AlertDialog has one confirmation action and no backdrop dismissal', () => {
  const confirmed = vi.fn();
  render(<OverlayExample kind="alert" confirmed={confirmed} />);
  const opener = node('button');
  opener.focus();
  click(opener);
  const dialog = node<HTMLDialogElement>('dialog[open][role="alertdialog"]');
  expect(node('dialog h2').textContent).toBe('알림');
  const message = node('dialog p');
  expect(message.id).not.toBe('');
  expect(message.textContent).toBe('처리했습니다.');
  expect(dialog.getAttribute('aria-describedby')).toBe(message.id);
  const actions = dialog.querySelectorAll('button');
  expect(Array.from(actions, (action) => action.textContent)).toEqual(['확인']);
  expect(document.activeElement).toBe(actions[0]);
  pointerDown(dialog);
  click(dialog);
  expect(dialog.open).toBe(true);
  click(actions[0]);
  expect(dialog.open).toBe(false);
  expect(confirmed).toHaveBeenCalledTimes(1);
  expect(document.activeElement).toBe(opener);
});

test('Dropdown keyboard activation, Escape, action and outside focus replace the live menu', () => {
  const selected = vi.fn();
  render(
    <>
      <Dropdown
        label="더 보기"
        items={[
          { id: 'rename', label: '이름 변경', onSelect: selected },
          { id: 'delete', label: '삭제', onSelect: selected },
        ]}
      />
      <Button type="button">다른 컨트롤</Button>
    </>,
  );
  const opener = node('[aria-haspopup="menu"]');
  expect(opener.textContent).toBe('더 보기');
  opener.focus();
  press(opener, 'ArrowUp');
  expect(node('[role="menu"]').classList.contains('left-0')).toBe(true);
  expect(node('[role="menu"]').classList.contains('right-0')).toBe(false);
  expect(document.activeElement?.textContent).toBe('삭제');
  press(node('[role="menu"]'), 'Home');
  expect(document.activeElement?.textContent).toBe('이름 변경');
  press(node('[role="menu"]'), 'Escape');
  expect(container.querySelector('[role="menu"]')).toBeNull();
  expect(document.activeElement).toBe(opener);
  click(opener);
  click(node('[role="menuitem"]'));
  expect(selected).toHaveBeenCalledTimes(1);
  expect(container.querySelector('[role="menu"]')).toBeNull();
  expect(document.activeElement).toBe(opener);
  click(opener);
  act(() => node('button:last-child:not([role="menuitem"])').focus());
  expect(container.querySelector('[role="menu"]')).toBeNull();
});

function ToastExample({ closeCalls }: { closeCalls: () => void }) {
  const [message, setMessage] = useState<string>();
  return (
    <>
      <Button type="button" onClick={() => setMessage('저장했습니다.')}>
        저장
      </Button>
      <Toast
        message={message}
        onClose={() => {
          closeCalls();
          setMessage(undefined);
        }}
      />
    </>
  );
}

test('Toast does not steal focus and cleans its DOM and Escape listener', () => {
  const closeCalls = vi.fn();
  render(<ToastExample closeCalls={closeCalls} />);
  const opener = node('button');
  opener.focus();
  click(opener);
  expect(node('[role="status"]').textContent).toBe('저장했습니다.');
  expect(node('[data-toast-surface]').classList.contains('z-30')).toBe(true);
  expect(document.activeElement).toBe(opener);
  const closeButton = node('[role="status"] + button');
  closeButton.focus();
  press(closeButton, 'Escape');
  expect(container.querySelector('[role="status"]')).toBeNull();
  expect(document.activeElement).toBe(opener);
  press(opener, 'Escape');
  expect(closeCalls).toHaveBeenCalledTimes(1);
  click(opener);
  node('[role="status"] + button').focus();
  click(node('[role="status"] + button'));
  expect(container.querySelector('[role="status"]')).toBeNull();
  expect(document.activeElement).toBe(opener);
  expect(closeCalls).toHaveBeenCalledTimes(2);
});
