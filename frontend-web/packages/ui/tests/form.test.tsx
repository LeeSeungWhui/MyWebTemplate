// @vitest-environment happy-dom
/**
 * 파일명: tests/form.test.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 공용 폼 어댑터의 값·오류·포커스·제출 상태 회귀 검증
 */

import { act, createRef, type JSX, useRef } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { SelectOption } from '../src/components/Select.tsx';
import { focusInvalidField, getFieldError, submitAppForm, useAppForm, useValidation } from '../src/form/useAppForm.ts';
import { ValidationHost } from '../src/form/ValidationHost.tsx';

const TEST_FORM_ID = 'adapter-test-form';
const ROLE_OPTIONS: readonly SelectOption[] = [
  { value: 'normal', label: '일반' },
  { value: 'admin', label: '관리자' },
];

/** 공용 어댑터 시험 값 계약 */
interface AdapterValues {
  /** 표시 이름 */
  nickname: string;
  /** 메모 */
  note: string;
  /** 숫자 초안 */
  amount: string;
  /** 역할 */
  role: string;
  /** 동의 여부 */
  agreed: boolean;
  /** 알림 여부 */
  notifications: boolean;
}

const INITIAL_ADAPTER_VALUES: AdapterValues = {
  nickname: '',
  note: '',
  amount: '',
  role: 'normal',
  agreed: false,
  notifications: true,
};

/** @description 표시 이름이 비었을 때만 오류를 내는 폼 검증 */
const validateValues = ({ value }: { value: AdapterValues }) =>
  value.nickname ? undefined : { fields: { nickname: [{ message: '이름을 입력해 주세요.' }] } };

/** 어댑터 시험 화면 계약 */
interface AdapterHarnessProps {
  /** 검증을 통과한 값 처리 */
  onSubmit: (value: AdapterValues) => void | Promise<void>;
}

const inputRef = createRef<HTMLInputElement>();
const numberInputRef = createRef<HTMLInputElement>();
const textareaRef = createRef<HTMLTextAreaElement>();
const selectRef = createRef<HTMLSelectElement>();
const checkboxRef = createRef<HTMLInputElement>();
const switchRef = createRef<HTMLInputElement>();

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

/**
 * @description 공용 폼 어댑터 여섯 종을 한 화면에 배치하는 시험 컴포넌트
 * @param props - 검증 통과 값 처리
 * @returns 제출 가능한 어댑터 시험 폼
 * @throws 없음
 */
const AdapterHarness = ({ onSubmit }: AdapterHarnessProps): JSX.Element => {
  const form = useAppForm({
    defaultValues: INITIAL_ADAPTER_VALUES,
    validators: { onChange: validateValues, onSubmit: validateValues },
    /** @description 첫 오류 필드로 포커스 이동 */
    onSubmitInvalid: () => focusInvalidField(TEST_FORM_ID),
    /** @description 검증 통과 값을 시험 처리로 전달 */
    onSubmit: ({ value }) => onSubmit(value),
  });
  return (
    <form.AppForm>
      <form
        id={TEST_FORM_ID}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (form.state.isSubmitting) return;
          void form.handleSubmit();
        }}
      >
        <form.AppField name="nickname">
          {(field) => <field.Input ref={inputRef} id="adapter-nickname" label="이름" serverError="서버 안내" />}
        </form.AppField>
        <form.AppField name="note">
          {(field) => <field.Textarea ref={textareaRef} id="adapter-note" label="메모" />}
        </form.AppField>
        <form.AppField name="amount">
          {(field) => <field.NumberInput ref={numberInputRef} id="adapter-amount" label="수량" />}
        </form.AppField>
        <form.AppField name="role">
          {(field) => <field.Select ref={selectRef} id="adapter-role" label="역할" options={ROLE_OPTIONS} />}
        </form.AppField>
        <form.AppField name="agreed">
          {(field) => <field.Checkbox ref={checkboxRef} id="adapter-agreed" label="동의" />}
        </form.AppField>
        <form.AppField name="notifications">
          {(field) => <field.Switch ref={switchRef} id="adapter-notifications" label="알림" />}
        </form.AppField>
        <form.SubmitButton label="저장" pendingLabel="저장 중…" />
      </form>
    </form.AppForm>
  );
};

/** @description 현재 루트에 어댑터 시험 화면 렌더링 */
const renderHarness = (onSubmit: (value: AdapterValues) => void | Promise<void>): void => {
  act(() => root.render(<AdapterHarness onSubmit={onSubmit} />));
};

test('forwards each typed field ref to its native focus target', () => {
  renderHarness(vi.fn());
  expect(inputRef.current).toBe(container.querySelector('#adapter-nickname'));
  expect(numberInputRef.current).toBe(container.querySelector('#adapter-amount'));
  expect(textareaRef.current).toBe(container.querySelector('#adapter-note'));
  expect(selectRef.current).toBe(container.querySelector('#adapter-role'));
  expect(checkboxRef.current).toBe(container.querySelector('#adapter-agreed'));
  expect(switchRef.current).toBe(container.querySelector('#adapter-notifications'));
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

/** @description Enter 키 입력을 전달하고 기본 동작 차단 여부 반환 */
const pressEnter = (control: HTMLInputElement, init: KeyboardEventInit = {}): boolean => {
  const event = new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true, ...init });
  act(() => control.dispatchEvent(event));
  return event.defaultPrevented;
};

/** @description 검증 통과 값으로 제출 가능한 상태 구성 */
const fillValidValues = (): void => {
  changeValue(findNode<HTMLInputElement>('#adapter-nickname'), '테스터');
  changeValue(findNode<HTMLTextAreaElement>('#adapter-note'), '메모');
  changeValue(findNode<HTMLInputElement>('#adapter-amount'), '12.5');
  act(() => {
    const roleSelect = findNode<HTMLSelectElement>('#adapter-role');
    roleSelect.value = 'admin';
    roleSelect.dispatchEvent(new Event('change', { bubbles: true }));
  });
  act(() => findNode<HTMLInputElement>('#adapter-agreed').click());
  act(() => findNode<HTMLInputElement>('#adapter-notifications').click());
};

test('binds string, number-draft, select, checkbox and switch values through the shared adapters', async () => {
  const onSubmit = vi.fn<(value: AdapterValues) => void>();
  renderHarness(onSubmit);
  fillValidValues();
  await act(async () => {
    findNode<HTMLButtonElement>('button[type="submit"]').click();
    await Promise.resolve();
  });
  expect(onSubmit).toHaveBeenCalledExactlyOnceWith({
    nickname: '테스터',
    note: '메모',
    amount: '12.5',
    role: 'admin',
    agreed: true,
    notifications: false,
  });
});

test('shows client validation before the subordinate server hint and exposes aria wiring', async () => {
  renderHarness(vi.fn());
  const nicknameInput = findNode<HTMLInputElement>('#adapter-nickname');
  await act(async () => {
    findNode<HTMLButtonElement>('button[type="submit"]').click();
    await Promise.resolve();
  });
  expect(container.textContent).toContain('이름을 입력해 주세요.');
  expect(nicknameInput.getAttribute('aria-invalid')).toBe('true');
  expect(nicknameInput.getAttribute('aria-describedby')).toContain('adapter-nickname-error');
  changeValue(nicknameInput, '테스터');
  expect(container.textContent).toContain('서버 안내');
  expect(container.textContent).not.toContain('이름을 입력해 주세요.');
  changeValue(nicknameInput, '');
  expect(container.textContent).toContain('이름을 입력해 주세요.');
  expect(container.textContent).not.toContain('서버 안내');
});

test('keeps the native Korean IME Enter guard and 80ms follow-up through FormInput', () => {
  renderHarness(vi.fn());
  const nicknameInput = findNode<HTMLInputElement>('#adapter-nickname');
  nicknameInput.focus();
  const clock = vi.spyOn(performance, 'now').mockReturnValue(1000);
  expect(pressEnter(nicknameInput, { isComposing: true, keyCode: 229, code: 'Enter' })).toBe(true);
  act(() => nicknameInput.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true })));
  clock.mockReturnValue(1005);
  expect(pressEnter(nicknameInput, { keyCode: 13 })).toBe(true);
  clock.mockReturnValue(1006);
  expect(pressEnter(nicknameInput, { keyCode: 13 })).toBe(false);
});

test('skips disabled, hidden, inert and nonfocusable error targets', () => {
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => callback(0));
  container.innerHTML =
    '<form id="focus-form"><input aria-invalid="true" disabled>' +
    '<input type="hidden" aria-invalid="true"><div hidden><input aria-invalid="true"></div>' +
    '<div inert><input aria-invalid="true"></div><input style="visibility:hidden" aria-invalid="true">' +
    '<input aria-invalid="true" id="eligible"></form>';
  focusInvalidField('focus-form');
  expect(document.activeElement?.id).toBe('eligible');
});

/** 어댑터 오류 시험 화면 계약 */
interface AdapterErrorHarnessProps {
  /** 제출 오류보다 뒤에 표시할 서버 안내 */
  serverError?: string;
}

const adapterErrorList = [
  ['agreed', '동의가 필요합니다.'],
  ['notified', '알림을 켜 주세요.'],
  ['amount', '금액을 확인해 주세요.'],
  ['memo', '메모를 확인해 주세요.'],
];

/**
 * @description 네 어댑터가 항상 제출 오류를 받는 시험 폼
 * @param props - 서버 안내
 * @returns 체크박스·스위치·숫자·여러 줄 입력의 오류 시험 폼
 * @throws 없음
 */
const AdapterErrorHarness = ({ serverError }: AdapterErrorHarnessProps): JSX.Element => {
  const validate = useValidation('adapter-error-form');
  const agreedRef = useRef<HTMLInputElement>(null);
  const form = useAppForm({
    formId: 'adapter-error-form',
    defaultValues: { agreed: false, notified: false, amount: '', memo: '' },
    validators: { onSubmit: () => ({ fields: Object.fromEntries(adapterErrorList) }) },
    onSubmitInvalid: ({ formApi }) => validate(false, getFieldError(formApi, 'agreed'), agreedRef),
  });
  return (
    <form.AppForm>
      <form
        id="adapter-error-form"
        onSubmit={(event) => {
          event.preventDefault();
          void submitAppForm(form);
        }}
      >
        <form.AppField name="agreed">
          {(field) => <field.Checkbox ref={agreedRef} id="agreed" label="동의" serverError={serverError} />}
        </form.AppField>
        <form.AppField name="notified">
          {(field) => <field.Switch id="notified" label="알림" serverError={serverError} />}
        </form.AppField>
        <form.AppField name="amount">
          {(field) => <field.NumberInput id="amount" label="금액" serverError={serverError} />}
        </form.AppField>
        <form.AppField name="memo">
          {(field) => <field.Textarea id="memo" label="메모" serverError={serverError} />}
        </form.AppField>
        <form.SubmitButton label="저장" />
      </form>
    </form.AppForm>
  );
};

test('adapter errors are announced once, in place or by the dialog, and stay linked', async () => {
  act(() => root.render(<AdapterErrorHarness serverError="서버 안내" />));
  for (const [id] of adapterErrorList) {
    expect(findNode(`#${id}`).getAttribute('aria-describedby')).toBe(`${id}-error`);
    expect(findNode(`#${id}-error`).getAttribute('role')).toBe('alert');
    expect(findNode(`#${id}-error`).textContent).toBe('서버 안내');
  }
  act(() =>
    root.render(
      <ValidationHost>
        <AdapterErrorHarness />
      </ValidationHost>,
    ),
  );
  expect(container.querySelector('#agreed-error')).toBeNull();
  await act(async () => findNode<HTMLButtonElement>('button[type="submit"]').click());
  expect(container.querySelectorAll('dialog[open]')).toHaveLength(1);
  expect(container.querySelector('[role="alert"]')).toBeNull();
  for (const [id, message] of adapterErrorList) {
    expect(findNode(`#${id}`).getAttribute('aria-describedby')).toBe(`${id}-error`);
    expect(findNode(`#${id}-error`).textContent).toBe(message);
    expect(findNode(`#${id}-error`).hidden).toBe(true);
  }
});

test('focuses the first invalid field after a failed submission', async () => {
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) =>
    Number(setTimeout(() => callback(performance.now()), 0)),
  );
  renderHarness(vi.fn());
  await act(async () => {
    findNode<HTMLButtonElement>('button[type="submit"]').click();
    await Promise.resolve();
  });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  expect(document.activeElement?.id).toBe('adapter-nickname');
});

test('disables the submit button and blocks duplicate submission while pending', async () => {
  let resolveSubmit: () => void = () => {};
  const pending = new Promise<void>((resolve) => {
    resolveSubmit = resolve;
  });
  const onSubmit = vi.fn(() => pending);
  renderHarness(onSubmit);
  fillValidValues();
  const submitButton = findNode<HTMLButtonElement>('button[type="submit"]');
  await act(async () => {
    submitButton.click();
    submitButton.click();
    await Promise.resolve();
  });
  expect(onSubmit).toHaveBeenCalledOnce();
  expect(submitButton.disabled).toBe(true);
  expect(submitButton.textContent).toBe('저장 중…');
  await act(async () => {
    resolveSubmit();
    await pending;
  });
  expect(submitButton.disabled).toBe(false);
  expect(submitButton.textContent).toBe('저장');
});

const ValidationHarness = (): JSX.Element => {
  const validate = useValidation('simple-validation');
  const missingRef = useRef<HTMLInputElement>(null);
  const hiddenRef = useRef<HTMLInputElement>(null);
  const disabledRef = useRef<HTMLInputElement>(null);
  const validRef = useRef<HTMLInputElement>(null);
  return (
    <form id="simple-validation">
      <input ref={hiddenRef} hidden aria-invalid="true" />
      <input ref={disabledRef} disabled aria-invalid="true" />
      <input ref={validRef} id="first-enabled" aria-invalid="true" />
      <button
        type="button"
        onClick={() => {
          if (!validate(true, '통과한 필드', validRef)) return;
          if (!validate(false, '숨김', hiddenRef)) return;
          if (!validate(false, '비활성', disabledRef)) return;
          validate(false, '', validRef);
        }}
      >
        지정
      </button>
      <button type="button" onClick={() => validate(false, '오류 대상')}>
        기본
      </button>
      <button type="button" onClick={() => validate(false, '연결되지 않은 값', missingRef)}>
        없음
      </button>
      <button type="button" onClick={() => validate(false, '비활성 값', disabledRef)}>
        비활성
      </button>
    </form>
  );
};

test.each([0, 1])(
  'skips hidden and disabled checks and restores focus for explicit and implicit targets (%i)',
  async (index) => {
    act(() =>
      root.render(
        <ValidationHost>
          <ValidationHarness />
        </ValidationHost>,
      ),
    );
    act(() => container.querySelectorAll('button')[index].click());
    const alert = container.querySelector('dialog[open]');
    expect(alert?.textContent).toContain(index ? '오류 대상' : '입력한 내용을 확인해 주세요.');
    expect(alert?.textContent).not.toMatch(/숨김|비활성|통과한 필드/);
    act(() => alert?.querySelector('button')?.click());
    await vi.waitFor(() => expect(document.activeElement?.id).toBe('first-enabled'));
  },
);

test.each([
  [2, '연결되지 않은 값'],
  [3, '비활성 값'],
] as const)(
  'announces the only error without redirecting a missing or unusable target (%i)',
  async (index, message) => {
    act(() =>
      root.render(
        <ValidationHost>
          <ValidationHarness />
        </ValidationHost>,
      ),
    );
    const unrelated = findNode<HTMLInputElement>('#first-enabled');
    const focus = vi.spyOn(unrelated, 'focus');
    await act(async () => {
      container.querySelectorAll('button')[index].click();
    });
    const alert = findNode<HTMLDialogElement>('dialog[open]');
    expect(alert.textContent).toContain(message);
    act(() => alert.querySelector('button')?.click());
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    expect(focus).not.toHaveBeenCalled();
  },
);

const SCREEN_ORDER_FORM_ID = 'screen-order-validation-form';
const MESSAGE_SOURCE_FORM_ID = 'message-source-validation-form';
const INELIGIBLE_FORM_ID = 'ineligible-validation-form';
const REPLACE_FORM_ID = 'replace-target-validation-form';

/**
 * @description 화면 순서와 반대 순서로 생성한 오류 가운데 첫 화면 필드를 선택하는 시험 폼
 * @returns 첫 필드에 포커스를 복원하는 검증 폼
 * @throws 없음
 */
const ScreenOrderHarness = (): JSX.Element => {
  const validate = useValidation(SCREEN_ORDER_FORM_ID);
  const firstRef = useRef<HTMLInputElement>(null);
  const secondRef = useRef<HTMLInputElement>(null);
  const form = useAppForm({
    formId: SCREEN_ORDER_FORM_ID,
    defaultValues: { first: '', second: '' },
    validators: {
      onSubmit: () => ({
        fields: {
          second: ['둘째 필드 오류'],
          first: ['첫째 필드 오류'],
        },
      }),
    },
    onSubmitInvalid: ({ formApi }) => {
      const firstIssue = getFieldError(formApi, 'first');
      if (!validate(firstIssue === undefined, firstIssue, firstRef)) return;
      const secondIssue = getFieldError(formApi, 'second');
      if (!validate(secondIssue === undefined, secondIssue, secondRef)) return;
    },
  });
  return (
    <form.AppForm>
      <form
        id={SCREEN_ORDER_FORM_ID}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void submitAppForm(form);
        }}
      >
        <form.AppField name="first">
          {(field) => <field.Input id="screen-order-first" ref={firstRef} label="첫째 필드" />}
        </form.AppField>
        <form.AppField name="second">
          {(field) => <field.Input id="screen-order-second" ref={secondRef} label="둘째 필드" />}
        </form.AppField>
        <form.SubmitButton label="확인" />
      </form>
    </form.AppForm>
  );
};

/** 메시지 출처 시험 폼 계약 */
interface MessageSourceHarnessProps {
  /** 검증기가 생성할 필드 오류 값 */
  errorValue: unknown;
}

/**
 * @description 원시 필드 오류 값 하나로 검증 대화상자를 여는 시험 폼
 * @param props - 검증기가 반환할 필드 오류 값
 * @returns 메시지 출처를 검사하는 검증 폼
 * @throws 없음
 */
const MessageSourceHarness = ({ errorValue }: MessageSourceHarnessProps): JSX.Element => {
  const validate = useValidation(MESSAGE_SOURCE_FORM_ID);
  const fieldRef = useRef<HTMLInputElement>(null);
  const form = useAppForm({
    formId: MESSAGE_SOURCE_FORM_ID,
    defaultValues: { messageField: '' },
    validators: {
      onSubmit: () => ({
        fields: { messageField: errorValue },
      }),
    },
    onSubmitInvalid: ({ formApi }) => {
      const fieldIssue = getFieldError(formApi, 'messageField');
      if (!validate(fieldIssue === undefined, fieldIssue, fieldRef)) return;
    },
  });
  return (
    <form.AppForm>
      <form
        id={MESSAGE_SOURCE_FORM_ID}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void submitAppForm(form);
        }}
      >
        <form.AppField name="messageField">
          {(field) => <field.Input id="message-source-field" ref={fieldRef} label="메시지 필드" />}
        </form.AppField>
        <form.SubmitButton label="확인" />
      </form>
    </form.AppForm>
  );
};

/** 부적격 대상 검증 시험 폼 계약 */
interface IneligibleTargetHarnessProps {
  /** 유효 대상까지 진행하지 않고 부적격 대상만 검사할지 여부 */
  onlyIneligible?: boolean;
}

/**
 * @description inert와 다른 폼 대상 뒤 유효 대상까지 검사하는 시험 폼
 * @param props - 부적격 대상만 검사할지 여부
 * @returns 부적격 대상 건너뛰기와 지연 안내를 검사하는 폼
 * @throws 없음
 */
const IneligibleTargetHarness = ({ onlyIneligible = false }: IneligibleTargetHarnessProps): JSX.Element => {
  const validate = useValidation(INELIGIBLE_FORM_ID);
  const inertRef = useRef<HTMLInputElement>(null);
  const otherFormRef = useRef<HTMLInputElement>(null);
  const eligibleRef = useRef<HTMLInputElement>(null);
  return (
    <>
      <form id={INELIGIBLE_FORM_ID}>
        <div inert>
          <input ref={inertRef} id="inert-target" aria-invalid="true" />
        </div>
        <input ref={eligibleRef} id="eligible-target" aria-invalid="true" />
        <button
          id="ineligible-trigger"
          type="button"
          onClick={() => {
            if (!validate(false, '숨김 대상', inertRef)) return;
            if (!validate(false, '다른 폼 대상', otherFormRef)) return;
            if (onlyIneligible) return;
            validate(false, '유효 대상', eligibleRef);
          }}
        >
          검증
        </button>
      </form>
      <form id="other-validation-form">
        <input ref={otherFormRef} id="other-form-target" aria-invalid="true" />
      </form>
    </>
  );
};

/** 교체 입력 검증 시험 폼 계약 */
interface ReplaceTargetHarnessProps {
  /** 같은 식별자 입력의 React key */
  inputKey: string;
}

/**
 * @description 동일 식별자 입력을 교체할 수 있는 검증 시험 폼
 * @param props - 입력에 적용할 key
 * @returns 같은 ID로 재마운트되는 검증 폼
 * @throws 없음
 */
const ReplaceTargetHarness = ({ inputKey }: ReplaceTargetHarnessProps): JSX.Element => {
  const validate = useValidation(REPLACE_FORM_ID);
  const targetRef = useRef<HTMLInputElement>(null);
  return (
    <form id={REPLACE_FORM_ID}>
      <input key={inputKey} ref={targetRef} id="replace-target" aria-invalid="true" />
      <button type="button" id="replace-trigger" onClick={() => validate(false, '교체 대상 오류', targetRef)}>
        검증
      </button>
    </form>
  );
};

test('selects the first failing field in screen order even when errors are generated in reverse order', async () => {
  act(() =>
    root.render(
      <ValidationHost>
        <ScreenOrderHarness />
      </ValidationHost>,
    ),
  );
  await act(async () => {
    findNode<HTMLButtonElement>('button[type="submit"]').click();
    await Promise.resolve();
  });
  const alert = findNode<HTMLDialogElement>('dialog[role="alertdialog"][open]');
  expect(alert.textContent).toContain('첫째 필드 오류');
  expect(alert.textContent).not.toContain('둘째 필드 오류');
  expect(container.querySelectorAll('[role="alertdialog"]')).toHaveLength(1);
  act(() => alert.querySelector('button')?.click());
  await vi.waitFor(() => expect(document.activeElement?.id).toBe('screen-order-first'));
});

test.each([
  ['문자열 오류', ['문자열 오류'], '문자열 오류'],
  ['객체 메시지 오류', [{ message: '객체 메시지 오류' }], '객체 메시지 오류'],
  ['메시지 없는 객체 오류', [{ code: 'EMPTY' }], '입력한 내용을 확인해 주세요.'],
] as const)('shows the field error source for %s and restores focus', async (_label, errorValue, expectedMessage) => {
  act(() =>
    root.render(
      <ValidationHost>
        <MessageSourceHarness errorValue={errorValue} />
      </ValidationHost>,
    ),
  );
  await act(async () => {
    findNode<HTMLButtonElement>('button[type="submit"]').click();
    await Promise.resolve();
  });
  const alert = findNode<HTMLDialogElement>('dialog[role="alertdialog"][open]');
  expect(alert.textContent).toContain(expectedMessage);
  expect(container.querySelectorAll('[role="alertdialog"]')).toHaveLength(1);
  act(() => alert.querySelector('button')?.click());
  await vi.waitFor(() => expect(document.activeElement?.id).toBe('message-source-field'));
});

test('skips inert and other-form targets and announces the first eligible field', async () => {
  act(() =>
    root.render(
      <ValidationHost>
        <IneligibleTargetHarness />
      </ValidationHost>,
    ),
  );
  await act(async () => {
    findNode<HTMLButtonElement>('#ineligible-trigger').click();
    await Promise.resolve();
  });
  const alert = findNode<HTMLDialogElement>('dialog[role="alertdialog"][open]');
  expect(alert.textContent).toContain('유효 대상');
  expect(alert.textContent).not.toMatch(/숨김 대상|다른 폼 대상/);
  expect(container.querySelectorAll('[role="alertdialog"]')).toHaveLength(1);
  act(() => alert.querySelector('button')?.click());
  await vi.waitFor(() => expect(document.activeElement?.id).toBe('eligible-target'));
});

test('shows a single deferred notice when every error target is ineligible', async () => {
  act(() =>
    root.render(
      <ValidationHost>
        <IneligibleTargetHarness onlyIneligible />
      </ValidationHost>,
    ),
  );
  const inertTarget = findNode<HTMLInputElement>('#inert-target');
  const otherTarget = findNode<HTMLInputElement>('#other-form-target');
  const inertFocus = vi.spyOn(inertTarget, 'focus');
  const otherFocus = vi.spyOn(otherTarget, 'focus');
  await act(async () => {
    findNode<HTMLButtonElement>('#ineligible-trigger').click();
    await Promise.resolve();
  });
  await vi.waitFor(() => expect(container.querySelector('dialog[role="alertdialog"][open]')).not.toBeNull());
  const alert = findNode<HTMLDialogElement>('dialog[role="alertdialog"][open]');
  expect(alert.textContent).toContain('숨김 대상');
  expect(alert.textContent).not.toContain('다른 폼 대상');
  expect(container.querySelectorAll('[role="alertdialog"]')).toHaveLength(1);
  act(() => alert.querySelector('button')?.click());
  await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  expect(inertFocus).not.toHaveBeenCalled();
  expect(otherFocus).not.toHaveBeenCalled();
});

test('does not steal focus to an input replaced under the same id while the notice is open', async () => {
  act(() =>
    root.render(
      <ValidationHost>
        <ReplaceTargetHarness inputKey="initial" />
      </ValidationHost>,
    ),
  );
  await act(async () => {
    findNode<HTMLButtonElement>('#replace-trigger').click();
    await Promise.resolve();
  });
  const alert = findNode<HTMLDialogElement>('dialog[role="alertdialog"][open]');
  act(() =>
    root.render(
      <ValidationHost>
        <ReplaceTargetHarness inputKey="replacement" />
      </ValidationHost>,
    ),
  );
  const replacement = findNode<HTMLInputElement>('#replace-target');
  const replacementFocus = vi.spyOn(replacement, 'focus');
  act(() => alert.querySelector('button')?.click());
  await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  expect(replacementFocus).not.toHaveBeenCalled();
  expect(document.activeElement).not.toBe(replacement);
});
