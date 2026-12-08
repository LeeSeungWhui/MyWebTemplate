// @vitest-environment happy-dom
/**
 * 파일명: tests/coreComponents.test.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: Lean Core 컴포넌트의 접근성 및 입력 상호작용 검사
 */

import { act, type ReactNode, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { Alert } from '../src/components/Alert';
import { Badge } from '../src/components/Badge';
import { Button } from '../src/components/Button';
import { Card } from '../src/components/Card';
import { Checkbox } from '../src/components/Checkbox';
import { Confirm } from '../src/components/Confirm';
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
      <Button type="submit">제출</Button>
    </form>,
  );
  click(node('button[disabled]'));
  expect(submit).not.toHaveBeenCalled();
  click(node('button:not([disabled])'));
  expect(submit).toHaveBeenCalledTimes(1);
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

function OverlayExample({ kind, confirmed }: { kind: string; confirmed: () => void }) {
  const [open, setOpen] = useState(false);
  const props = { open, title: '대화 제목', onClose: () => setOpen(false) };
  return (
    <>
      <Button type="button" onClick={() => setOpen(true)}>
        열기
      </Button>
      {kind === 'modal' && <Modal {...props}>본문</Modal>}
      {kind === 'drawer' && <Drawer {...props}>본문</Drawer>}
      {kind === 'confirm' && <Confirm {...props} message="검토해 주세요." onConfirm={confirmed} />}
    </>
  );
}

test.each(['modal', 'confirm', 'drawer'])(
  '%s closes on synthetic cancel or the close control and restores focus',
  (kind) => {
    const confirmed = vi.fn();
    render(<OverlayExample kind={kind} confirmed={confirmed} />);
    const opener = node('button');
    opener.focus();
    click(opener);
    const dialog = node<HTMLDialogElement>('dialog');
    expect(dialog.open).toBe(true);
    expect(document.activeElement?.textContent).toBe('닫기');
    act(() => dialog.dispatchEvent(new Event('cancel', { bubbles: true, cancelable: true })));
    expect(container.querySelector('dialog')).toBeNull();
    expect(document.activeElement).toBe(opener);
    click(opener);
    click(node('dialog button'));
    expect(container.querySelector('dialog')).toBeNull();
    expect(document.activeElement).toBe(opener);
    expect(confirmed).not.toHaveBeenCalled();
    if (kind === 'confirm') {
      click(opener);
      click(node('dialog button:last-child:not([data-tone="secondary"])'));
      expect(confirmed).toHaveBeenCalledTimes(1);
      expect(container.querySelector('dialog')).toBeNull();
    }
  },
);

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
  opener.focus();
  press(opener, 'ArrowUp');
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
