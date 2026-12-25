// @vitest-environment happy-dom
/**
 * 파일명: tests/components.test.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 공용 UI 컴포넌트의 접근성·입력·초점 계약 검증
 */

import { act, type ReactNode, useRef, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { getByLabel, getByRole } from '../../../tools/testQueries.ts';
import { Alert } from '../src/components/Alert.tsx';
import { AlertDialog } from '../src/components/AlertDialog.tsx';
import { Badge } from '../src/components/Badge.tsx';
import { Button } from '../src/components/Button.tsx';
import { buttonClassName } from '../src/components/buttonClassName.ts';
import { Card } from '../src/components/Card.tsx';
import { Checkbox } from '../src/components/Checkbox.tsx';
import { Confirm } from '../src/components/Confirm.tsx';
import type { DrawerSide } from '../src/components/DialogSurface.tsx';
import { Drawer } from '../src/components/Drawer.tsx';
import { Dropdown } from '../src/components/Dropdown.tsx';
import { Empty } from '../src/components/Empty.tsx';
import { FieldError } from '../src/components/FieldError.tsx';
import { Icon } from '../src/components/Icon.tsx';
import { Input } from '../src/components/Input.tsx';
import { Loading } from '../src/components/Loading.tsx';
import { Modal } from '../src/components/Modal.tsx';
import { NumberInput } from '../src/components/NumberInput.tsx';
import { Pagination } from '../src/components/Pagination.tsx';
import { Select } from '../src/components/Select.tsx';
import { Skeleton } from '../src/components/Skeleton.tsx';
import { Stat } from '../src/components/Stat.tsx';
import { Switch } from '../src/components/Switch.tsx';
import { Tab } from '../src/components/Tab.tsx';
import { Textarea } from '../src/components/Textarea.tsx';
import { ThemeToggle } from '../src/components/ThemeToggle.tsx';
import { Toast } from '../src/components/Toast.tsx';
import { validationDescriptionContext } from '../src/components/validationDescriptionContext.ts';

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
  const [textValue, setTextValue] = useState('');
  const [memoValue, setMemoValue] = useState('');
  const [numberValue, setNumberValue] = useState('');
  const [selectionValue, setSelectionValue] = useState('A');
  const [isChecked, setIsChecked] = useState(false);
  const [isEnabled, setIsEnabled] = useState(false);
  return (
    <>
      <Input
        id="word"
        label="단어"
        error="값을 입력해 주세요."
        placeholder="단어 입력"
        aria-describedby="word-hint"
        value={textValue}
        onValueChange={setTextValue}
      />
      <Textarea
        id="memo"
        label="메모"
        error="메모 오류"
        placeholder="메모 입력"
        aria-describedby="memo-hint"
        value={memoValue}
        onValueChange={setMemoValue}
      />
      <NumberInput id="number" label="숫자" min={0} step="any" value={numberValue} onValueChange={setNumberValue} />
      <Select
        id="select"
        label="선택"
        error="선택 오류"
        aria-describedby="select-hint"
        options={[
          { value: 'A', label: '첫째' },
          { value: 'B', label: '둘째' },
        ]}
        value={selectionValue}
        onValueChange={setSelectionValue}
      />
      <Checkbox id="check" label="약관 동의" checked={isChecked} onValueChange={setIsChecked} />
      <Switch id="switch" label="알림 수신" checked={isEnabled} onValueChange={setIsEnabled} />
      <output>{[textValue, memoValue, numberValue, selectionValue, isChecked, isEnabled].join('|')}</output>
    </>
  );
}

function changeValue(control: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  act(() => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(control), 'value')?.set?.call(control, value);
    control.dispatchEvent(new InputEvent('input', { bubbles: true, data: value, isComposing: true }));
  });
}

test('all six inputs bind across rerenders, expose labels and preserve Korean composition', () => {
  render(<Controls />);
  const input = getByLabel(container, '단어');
  const memo = getByLabel<HTMLTextAreaElement>(container, '메모');
  const select = getByLabel<HTMLSelectElement>(container, '선택');
  const numberInput = getByLabel(container, '숫자');
  const checkbox = getByRole<HTMLInputElement>(container, 'checkbox', '약관 동의');
  const toggle = getByRole<HTMLInputElement>(container, 'switch', '알림 수신');
  // The queries above also accept aria-label, so the visible <label> is checked on its own.
  expect(
    [input, memo, select, numberInput, checkbox, toggle].map((control) => control.labels?.[0]?.textContent),
  ).toEqual(['단어', '메모', '선택', '숫자', '약관 동의', '알림 수신']);
  expect(input.getAttribute('aria-describedby')).toBe('word-hint word-error');
  expect(document.getElementById('word-error')?.textContent).toBe('값을 입력해 주세요.');
  expect(memo.getAttribute('aria-describedby')).toBe('memo-hint memo-error');
  expect(select.getAttribute('aria-describedby')).toBe('select-hint select-error');
  input.focus();
  changeValue(input, '한');
  expect(node('output').textContent).toMatch(/^한\|/);
  expect(press(input, 'Enter', { isComposing: true }).defaultPrevented).toBe(true);
  expect(press(input, 'Enter', { keyCode: 229 }).defaultPrevented).toBe(true);
  expect(press(input, 'Enter').defaultPrevented).toBe(false);
  changeValue(input, '한글');
  expect(document.activeElement).toBe(input);
  for (const control of [input, memo]) {
    expect(control.classList.contains('placeholder:text-muted')).toBe(true);
    expect(control.classList.contains('placeholder:text-muted/70')).toBe(false);
  }
  changeValue(memo, '한글\n두 줄');
  changeValue(numberInput, '42.5');
  act(() => {
    select.value = 'B';
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
  click(checkbox);
  click(toggle);
  expect(node('output').textContent).toBe('한글|한글\n두 줄|42.5|B|true|true');
  expect(toggle.checked).toBe(true);
});

test('Select, Checkbox and Switch keep the caller class on the part people see', () => {
  render(
    <>
      <Select id="select" label="선택" className="max-w-40" options={[]} value="" onValueChange={vi.fn()} />
      <Checkbox id="check" label="동의" className="mt-4" checked={false} onValueChange={vi.fn()} />
      <Switch id="switch" label="알림" className="mt-6" checked={false} onValueChange={vi.fn()} />
    </>,
  );
  expect([...getByLabel(container, '선택').classList]).toEqual(expect.arrayContaining(['max-w-40', 'appearance-none']));
  // The native input is invisible, so a class on it would change nothing or uncover it.
  for (const [label, className, hiddenBy] of [
    ['동의', 'mt-4', 'opacity-0'],
    ['알림', 'mt-6', 'sr-only'],
  ]) {
    const control = getByLabel(container, label);
    const surface = control.closest('label');
    expect(surface?.htmlFor).toBe(control.id);
    expect([...(surface as HTMLLabelElement).classList]).toEqual(expect.arrayContaining([className, 'cursor-pointer']));
    expect(control.classList.contains(className)).toBe(false);
    expect(control.classList.contains(hiddenBy)).toBe(true);
  }
});

test('Input places an adornment against its box, apart from the label and the error', () => {
  render(
    <Input
      id="word"
      label="단어"
      error="값을 입력해 주세요."
      adornment={<span data-adornment="true" />}
      value=""
      onValueChange={vi.fn()}
    />,
  );
  const box = node('[data-adornment]').parentElement;
  expect(box?.classList.contains('relative')).toBe(true);
  const input = getByLabel(container, '단어');
  expect(box?.contains(input)).toBe(true);
  expect(box?.querySelector('label, [role="alert"]')).toBeNull();
  expect(input.hasAttribute('adornment')).toBe(false);
});

test.each([
  [false, 'alert', false],
  [true, null, true],
])('FieldError announced by a dialog (%s) stays linked as a description only', (isAnnounced, role, isHidden) => {
  render(
    <validationDescriptionContext.Provider value={isAnnounced}>
      <FieldError fieldId="word" message="값을 입력해 주세요." />
      <FieldError fieldId="empty" />
    </validationDescriptionContext.Provider>,
  );
  const error = node('#word-error');
  expect(error.textContent).toBe('값을 입력해 주세요.');
  expect(error.getAttribute('role')).toBe(role);
  expect(error.hidden).toBe(isHidden);
  expect(container.querySelectorAll('p')).toHaveLength(1);
});

test('Input blocks only the commit Enter when the X11 key timestamp precedes compositionend', () => {
  const onCompositionEnd = vi.fn();
  render(<Input id="task" label="업무" value="한글" onValueChange={vi.fn()} onCompositionEnd={onCompositionEnd} />);
  const input = getByLabel(container, '업무');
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

  expect(onCompositionEnd).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ nativeEvent: compositionEnd }));
  clock.mockReturnValue(38042.9);
  expect(press(input, 'Enter', { code: 'Enter', keyCode: 13, timeStamp: 38038.2 }).defaultPrevented).toBe(true);
  clock.mockReturnValue(38043.9);
  expect(press(input, 'Enter', { code: 'Enter', keyCode: 13, timeStamp: 38043.8 }).defaultPrevented).toBe(false);
});

test('Input blocks only the forwarded Enter after macOS Chrome IME Enter/229', () => {
  render(<Input id="task" label="업무" value="한글" onValueChange={vi.fn()} />);
  const input = getByLabel(container, '업무');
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
  const input = getByLabel(container, '업무');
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
  const input = getByLabel(container, '업무');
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
  const input = getByLabel(container, '업무');
  input.focus();
  const clock = vi.spyOn(performance, 'now').mockReturnValue(1000);
  const enter = { code: 'Enter', keyCode: 13 };
  const composingEnter = press(input, 'Enter', { ...enter, keyCode, isComposing: true });
  expect(composingEnter.defaultPrevented).toBe(true);

  if (released) {
    const keyup = new KeyboardEvent('keyup', { ...enter, key: 'Enter', bubbles: true });
    act(() => input.dispatchEvent(keyup));
    expect(onKeyUp).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ nativeEvent: keyup }));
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

test('buttonClassName supports a link with a secondary tone, a custom class and small sizing', () => {
  render(
    <a href="/dashboard" className={buttonClassName({ tone: 'secondary', size: 'sm', className: 'w-full' })}>
      대시보드
    </a>,
  );
  const link = node('a');
  expect([...link.classList]).toEqual(
    expect.arrayContaining(['rounded-md', 'min-h-9', 'w-full', 'aria-pressed:bg-accent-soft']),
  );
  expect(buttonClassName().split(' ')).toEqual(expect.arrayContaining(['min-h-10', 'bg-accent', 'text-on-accent']));
});

test('ThemeToggle has one controlled selection and supports native activation and reselecting auto', () => {
  const onSelect = vi.fn();
  render(<ThemeToggle onSelect={onSelect} />);
  const group = node('fieldset');
  const [auto, light, dark] = group.querySelectorAll('button');
  expect(group.querySelector('legend')?.textContent).toBe('화면 테마');
  expect(Array.from(group.querySelectorAll('button'), (button) => [button.type, button.textContent])).toEqual([
    ['button', '자동'],
    ['button', '라이트'],
    ['button', '다크'],
  ]);
  expect([...group.querySelectorAll('[aria-pressed="true"]')]).toEqual([auto]);
  click(auto);
  expect(onSelect).toHaveBeenNthCalledWith(1, undefined);

  light.focus();
  expect(document.activeElement).toBe(light);
  // Happy DOM does not synthesize the native button click after Enter.
  act(() => light.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 })));
  expect(onSelect).toHaveBeenNthCalledWith(2, 'light');
  expect([...group.querySelectorAll('[aria-pressed="true"]')]).toEqual([auto]);
  render(<ThemeToggle value="light" onSelect={onSelect} />);
  expect([...group.querySelectorAll('[aria-pressed="true"]')]).toEqual([light]);

  click(dark);
  expect(onSelect).toHaveBeenNthCalledWith(3, 'dark');
  render(<ThemeToggle value="dark" onSelect={onSelect} />);
  expect([...group.querySelectorAll('[aria-pressed="true"]')]).toEqual([dark]);
  click(auto);
  expect(onSelect).toHaveBeenNthCalledWith(4, undefined);
});

test('Button preserves caller wrapping utilities without a default nowrap override', () => {
  const title = '최대길이업무제목'.repeat(25);
  render(
    <Button type="button" className="min-w-0 flex-1 justify-start text-left wrap-anywhere break-keep">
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
  expect(document.getElementById(card.getAttribute('aria-labelledby') ?? '')?.textContent).toBe('이번 달');
  expect(card.querySelector('[data-tone="success"]')?.textContent).toBe('정상');
  expect(card.querySelector('dl')?.textContent).toMatch(/처리15지난달 12건/);
  expect(node('button').parentElement?.textContent).toContain('검색 결과 없음검색어를 바꿔 주세요.');
  expect(node('div[aria-hidden="true"]').textContent).toBe('');
});

test('Card keeps a header action outside its section name', () => {
  render(
    <Card title="작업 현황" action={<Button type="button">새 작업</Button>}>
      본문
    </Card>,
  );
  const card = node('section');
  const heading = node('h2');
  const action = node('button');
  expect(card.getAttribute('aria-labelledby')).toBe(heading.id);
  expect(heading.textContent).toBe('작업 현황');
  expect(action.parentElement).toBe(heading.parentElement);
  expect(action.textContent).toBe('새 작업');
});

test.each([
  ['info', '안내', 'border-accent-border', 'bg-accent-soft', 'text-accent'],
  ['warning', '주의', 'border-warning-border', 'bg-warning-soft', 'text-warning'],
] as const)('Badge renders the %s palette', (tone, label, ...classes) => {
  render(<Badge tone={tone}>{label}</Badge>);
  const badge = node(`[data-tone="${tone}"]`);
  expect(badge.textContent).toBe(label);
  expect([...badge.classList]).toEqual(expect.arrayContaining(classes));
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

function PageExample({ label }: { label?: string }) {
  const [page, setPage] = useState(1);
  return <Pagination page={page} totalPages={2} label={label} onPageChange={setPage} />;
}

test.each([
  [undefined, '페이지 이동'],
  ['업무 페이지', '업무 페이지'],
])('Pagination preserves its edges and uses navigation label %s', (label, expectedLabel) => {
  render(<PageExample label={label} />);
  const [previous, next] = node(`nav[aria-label="${expectedLabel}"]`).querySelectorAll('button');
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
      {kind === 'alert' && <AlertDialog open={open} message="처리했습니다." onClose={onClose} onConfirm={confirmed} />}
    </>
  );
}

test.each(['modal', 'drawer'] as const)(
  '%s stays mounted during close and restores focus from Escape and its header control',
  (kind) => {
    render(<OverlayExample kind={kind} confirmed={vi.fn()} />);
    const opener = node('button');
    const dialog = node<HTMLDialogElement>('dialog');
    expect(dialog.open).toBe(false);
    opener.focus();
    click(opener);
    expect(dialog.open).toBe(true);
    const close = getByRole(dialog, 'button', '닫기');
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
  const dialog = getByRole<HTMLDialogElement>(container, 'dialog');
  pointerDown(getByLabel(dialog, '초안'));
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
  const dialog = getByRole<HTMLDialogElement>(container, 'dialog');
  act(() => dialog.close());
  expect(dismissed).toHaveBeenCalledTimes(1);
  expect(document.activeElement).toBe(opener);
  click(opener);
  expect(dialog.open).toBe(true);
  act(() => dialog.dispatchEvent(new Event('close')));
  expect(dialog.open).toBe(true);
  expect(dismissed).toHaveBeenCalledTimes(1);
  click(getByRole(dialog, 'button', '닫기'));
  expect(dialog.open).toBe(false);
  expect(dismissed).toHaveBeenCalledTimes(2);
});

test('Modal retains its form draft and respects backdrop opt-out', () => {
  render(<OverlayExample kind="modal" closeOnBackdrop={false} confirmed={vi.fn()} />);
  const opener = node('button');
  const dialog = node<HTMLDialogElement>('dialog');
  click(opener);
  const draft = getByLabel(dialog, '초안');
  draft.value = '수정한 초안';
  click(draft);
  pointerDown(dialog);
  click(dialog);
  expect(dialog.open).toBe(true);
  click(getByRole(dialog, 'button', '닫기'));
  expect(dialog.open).toBe(false);
  expect(dialog.contains(draft)).toBe(true);
  click(opener);
  expect(getByLabel(getByRole(container, 'dialog'), '초안').value).toBe('수정한 초안');
});

test.each(['left', 'right', 'top', 'bottom'] as const)(
  'Drawer %s closes from its backdrop or collapse control, but not its body',
  (side) => {
    render(<OverlayExample kind="drawer" side={side} confirmed={vi.fn()} />);
    const opener = node('button');
    opener.focus();
    click(opener);
    const dialog = getByRole<HTMLDialogElement>(container, 'dialog');
    expect(dialog.dataset.side).toBe(side);
    click(node('dialog p'));
    expect(dialog.open).toBe(true);
    pointerDown(dialog);
    click(dialog);
    expect(dialog.open).toBe(false);
    expect(document.activeElement).toBe(opener);
    click(opener);
    click(getByRole(dialog, 'button', '드로어 접기'));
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
  const dialog = getByRole<HTMLDialogElement>(container, 'dialog');
  expect(document.activeElement).toBe(getByRole(dialog, 'button', '닫기'));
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
  const dialog = getByRole<HTMLDialogElement>(container, 'alertdialog');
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
  const dialog = getByRole<HTMLDialogElement>(container, 'alertdialog');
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

function ToastExample({ closeCalls, inline }: { closeCalls: () => void; inline?: boolean }) {
  const [message, setMessage] = useState<string>();
  return (
    <>
      <Button type="button" onClick={() => setMessage('저장했습니다.')}>
        저장
      </Button>
      <Toast
        message={message}
        position={inline ? 'inline' : undefined}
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
  const closeButton = getByRole(container, 'button', '닫기');
  closeButton.focus();
  press(closeButton, 'Escape');
  expect(container.querySelector('[role="status"]')).toBeNull();
  expect(document.activeElement).toBe(opener);
  press(opener, 'Escape');
  expect(closeCalls).toHaveBeenCalledTimes(1);
  click(opener);
  const reopenedCloseButton = getByRole(container, 'button', '닫기');
  reopenedCloseButton.focus();
  click(reopenedCloseButton);
  expect(container.querySelector('[role="status"]')).toBeNull();
  expect(document.activeElement).toBe(opener);
  expect(closeCalls).toHaveBeenCalledTimes(2);
});

test('in-flow feedback stays dismissible by keyboard and returns focus to the initiating action', () => {
  const closeCalls = vi.fn();
  render(<ToastExample inline closeCalls={closeCalls} />);
  const opener = node('button');
  opener.focus();
  click(opener);
  const status = node('[role="status"]');
  expect(status.textContent).toBe('저장했습니다.');
  expect(status.parentElement?.classList.contains('fixed')).toBe(false);
  const dismiss = getByRole(container, 'button', '닫기');
  dismiss.focus();
  press(dismiss, 'Escape');
  expect(container.querySelector('[role="status"]')).toBeNull();
  expect(document.activeElement).toBe(opener);
  expect(closeCalls).toHaveBeenCalledOnce();
});

/** @description 알림 문구를 바꾸고 두 번째 실행 버튼을 없앨 수 있는 예제 */
function UpdatingToast({ message, isRemoved }: { message?: string; isRemoved?: boolean }) {
  const fallbackRef = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button type="button">첫 실행</button>
      {!isRemoved && <button type="button">둘째 실행</button>}
      <button type="button" ref={fallbackRef}>
        대체 위치
      </button>
      <Toast message={message} returnFocusRef={fallbackRef} onClose={vi.fn()} />
    </>
  );
}

test('an updated Toast keeps focus on its close button and still returns it to the first opener', () => {
  render(<UpdatingToast />);
  getByRole(container, 'button', '첫 실행').focus();
  render(<UpdatingToast message="연결할 수 없습니다. 요청 ID a" />);
  const dismiss = getByRole(container, 'button', '닫기');
  dismiss.focus();
  render(<UpdatingToast message="연결할 수 없습니다. 요청 ID b" />);
  expect(node('[role="status"]').textContent).toBe('연결할 수 없습니다. 요청 ID b');
  expect(document.activeElement).toBe(dismiss);
  render(<UpdatingToast message="연결할 수 없습니다. 요청 ID c" />);
  expect(document.activeElement).toBe(dismiss);
  render(<UpdatingToast />);
  expect(document.activeElement).toBe(getByRole(container, 'button', '첫 실행'));
});

test('an updated Toast returns focus to the latest action, or to the fallback when that is gone', () => {
  render(<UpdatingToast />);
  getByRole(container, 'button', '첫 실행').focus();
  render(<UpdatingToast message="등록했습니다." />);
  const secondAction = getByRole(container, 'button', '둘째 실행');
  secondAction.focus();
  render(<UpdatingToast message="수정했습니다." />);
  expect(document.activeElement).toBe(secondAction);
  getByRole(container, 'button', '닫기').focus();
  render(<UpdatingToast />);
  expect(document.activeElement).toBe(secondAction);

  render(<UpdatingToast message="삭제했습니다." />);
  getByRole(container, 'button', '닫기').focus();
  render(<UpdatingToast message="삭제했습니다." isRemoved />);
  render(<UpdatingToast isRemoved />);
  expect(document.activeElement).toBe(getByRole(container, 'button', '대체 위치'));
});

test('two open Toasts each return focus to the action, never to the other one', () => {
  const show = (messageList: [string?, string?]) =>
    render(
      <>
        <button type="button">실행</button>
        {messageList.map((message, index) => (
          <section key={index === 0 ? 'a' : 'b'} aria-label={index === 0 ? '첫째 자리' : '둘째 자리'}>
            <Toast message={message} onClose={vi.fn()} />
          </section>
        ))}
      </>,
    );
  show([undefined, undefined]);
  const firstSlot = getByRole(container, 'region', '첫째 자리');
  const secondSlot = getByRole(container, 'region', '둘째 자리');
  const action = getByRole(container, 'button', '실행');
  action.focus();
  show(['첫 알림', '둘째 알림']);
  getByRole(firstSlot, 'button', '닫기').focus();
  show(['첫 알림', '둘째 알림. 요청 ID b']);
  show([undefined, '둘째 알림. 요청 ID b']);
  expect(document.activeElement).toBe(action);
  getByRole(secondSlot, 'button', '닫기').focus();
  show([undefined, undefined]);
  expect(document.activeElement).toBe(action);
});

test('Escape closes an open dialog before the Toast behind it', () => {
  const closeCalls = vi.fn();
  render(
    <>
      <dialog open />
      <Toast message="저장했습니다." onClose={closeCalls} />
    </>,
  );
  const dialog = getByRole(container, 'dialog');
  press(dialog, 'Escape');
  expect(closeCalls).not.toHaveBeenCalled();
  dialog.removeAttribute('open');
  press(document.body, 'Escape');
  expect(closeCalls).toHaveBeenCalledOnce();
});

test('an updated Toast recovers focus that the action itself removed', () => {
  render(<UpdatingToast />);
  const firstAction = getByRole(container, 'button', '첫 실행');
  firstAction.focus();
  render(<UpdatingToast message="등록했습니다." />);
  (document.activeElement as HTMLElement).blur();
  render(<UpdatingToast message="삭제했습니다." />);
  expect(document.activeElement).toBe(firstAction);
});

test('a reused Toast clears its earlier opener after closing', () => {
  const show = (messageList: [string?, string?]) =>
    render(
      <>
        <button type="button">첫 실행</button>
        <button type="button">둘째 실행</button>
        <Toast message={messageList[0]} onClose={vi.fn()} />
        <section aria-label="둘째 자리">
          <Toast message={messageList[1]} onClose={vi.fn()} />
        </section>
      </>,
    );
  show([undefined, undefined]);
  getByRole(container, 'button', '첫 실행').focus();
  show(['첫 번째 알림', undefined]);
  show([undefined, undefined]);
  getByRole(container, 'button', '둘째 실행').focus();
  show([undefined, '두 번째 알림']);
  const secondCloseButton = getByRole(getByRole(container, 'region', '둘째 자리'), 'button', '닫기');
  secondCloseButton.focus();
  show(['새 알림', '두 번째 알림']);
  show([undefined, '두 번째 알림']);
  expect(document.activeElement).toBe(secondCloseButton);
});
