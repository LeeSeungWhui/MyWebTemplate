// @vitest-environment happy-dom
/**
 * 파일명: tests/formAdapters.test.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: Showcase 확장 폼 어댑터 여섯 종의 값·오류·포커스 회귀 검증
 */

import { focusInvalidField, getFieldError, submitAppForm, useValidation } from '@myweb/ui/form';
import { ValidationHost } from '@myweb/ui/form/ValidationHost';
import { act, createRef, type JSX, useRef } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { showcaseFixtureObj } from '../src/fixtures/overview.ts';
import { useAppForm } from '../src/lib/form/useAppForm.ts';
import { zod } from '../src/lib/schema.ts';

const adapterSchema = zod.object({
  team: zod.enum(showcaseFixtureObj.channelOptionList, { error: '목록에서 팀을 선택해 주세요.' }),
  priority: zod.enum(['normal', 'urgent']),
  date: zod.iso.date({ error: '날짜를 입력해 주세요.' }),
  time: zod.iso.time({ precision: -1, error: '시간을 입력해 주세요.' }),
  isReminder: zod.boolean(),
  note: zod.string().check(zod.trim(), zod.minLength(1, '메모를 입력해 주세요.'), zod.maxLength(2000)),
});
const TEST_FORM_ID = 'showcase-adapter-form';

/** Showcase 어댑터 시험 값 계약 */
interface ShowcaseAdapterValues {
  /** 담당 팀 */
  team: string;
  /** 우선순위 */
  priority: 'normal' | 'urgent';
  /** 날짜 */
  date: string;
  /** 시간 */
  time: string;
  /** 리마인더 여부 */
  isReminder: boolean;
  /** 메모 */
  note: string;
}

const INITIAL_SHOWCASE_VALUES: ShowcaseAdapterValues = {
  team: '',
  priority: 'normal',
  date: '',
  time: '',
  isReminder: false,
  note: showcaseFixtureObj.editorSeed,
};

/** Showcase 어댑터 시험 화면 계약 */
interface ShowcaseAdapterHarnessProps {
  /** 검증을 통과한 값 처리 */
  onSubmit: (value: ShowcaseAdapterValues) => void;
}

const comboboxRef = createRef<HTMLInputElement>();
const radioboxRef = createRef<HTMLInputElement>();
const dateInputRef = createRef<HTMLInputElement>();
const timeInputRef = createRef<HTMLInputElement>();
const checkButtonRef = createRef<HTMLButtonElement>();
const easyEditorRef = createRef<HTMLTextAreaElement>();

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
 * @description Showcase 확장 어댑터 여섯 종을 한 화면에 배치하는 시험 컴포넌트
 * @param props - 검증 통과 값 처리
 * @returns 제출 가능한 Showcase 어댑터 시험 폼
 * @throws 없음
 */
const ShowcaseAdapterHarness = ({ onSubmit }: ShowcaseAdapterHarnessProps): JSX.Element => {
  const form = useAppForm({
    defaultValues: INITIAL_SHOWCASE_VALUES,
    validators: { onSubmit: adapterSchema },
    /** @description 첫 오류 필드로 포커스 이동 */
    onSubmitInvalid: () => focusInvalidField(TEST_FORM_ID),
    /** @description 검증 통과 값을 시험 처리로 전달 */
    onSubmit: ({ value }) => onSubmit(adapterSchema.parse(value)),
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
        <form.AppField name="team">
          {(field) => (
            <field.Combobox
              ref={comboboxRef}
              id="showcase-team"
              label="팀"
              options={showcaseFixtureObj.channelOptionList}
            />
          )}
        </form.AppField>
        <form.AppField name="priority">
          {(field) => (
            <field.Radiobox
              ref={radioboxRef}
              id="showcase-priority"
              label="우선순위"
              options={showcaseFixtureObj.priorityOptionList}
            />
          )}
        </form.AppField>
        <form.AppField name="date">
          {(field) => <field.DateInput ref={dateInputRef} id="showcase-date" label="날짜" />}
        </form.AppField>
        <form.AppField name="time">
          {(field) => <field.TimeInput ref={timeInputRef} id="showcase-time" label="시간" />}
        </form.AppField>
        <form.AppField name="isReminder">
          {(field) => <field.CheckButton ref={checkButtonRef} id="showcase-reminder" label="리마인더" />}
        </form.AppField>
        <form.AppField name="note">
          {(field) => (
            <field.EasyEditor
              ref={easyEditorRef}
              id="showcase-note"
              label="메모"
              initial={showcaseFixtureObj.editorSeed}
            />
          )}
        </form.AppField>
        <form.SubmitButton label="저장" pendingLabel="저장 중…" />
      </form>
    </form.AppForm>
  );
};

/** @description 현재 루트에 Showcase 어댑터 시험 화면 렌더링 */
const renderHarness = (onSubmit: (value: ShowcaseAdapterValues) => void): void => {
  act(() => root.render(<ShowcaseAdapterHarness onSubmit={onSubmit} />));
};

test('forwards each typed field ref to its native focus target', () => {
  renderHarness(vi.fn());
  expect(comboboxRef.current).toBe(container.querySelector('#showcase-team'));
  expect(radioboxRef.current).toBe(container.querySelector('#showcase-priority-normal'));
  expect(dateInputRef.current).toBe(container.querySelector('#showcase-date'));
  expect(timeInputRef.current).toBe(container.querySelector('#showcase-time'));
  expect(checkButtonRef.current).toBe(container.querySelector('#showcase-reminder'));
  expect(easyEditorRef.current).toBe(container.querySelector('#showcase-note'));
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

/** @description 검증 통과 값으로 제출 가능한 상태 구성 */
const fillValidValues = (): void => {
  changeValue(findNode<HTMLInputElement>('#showcase-team'), '기획');
  chooseOption('기획');
  act(() => findNode<HTMLInputElement>('#showcase-priority-urgent').click());
  changeValue(findNode<HTMLInputElement>('#showcase-date'), '2026-12-12');
  changeValue(findNode<HTMLInputElement>('#showcase-time'), '13:30');
  act(() => findNode<HTMLButtonElement>('#showcase-reminder').click());
};

test('binds all six Showcase field adapters and submits parsed values', async () => {
  const onSubmit = vi.fn<(value: ShowcaseAdapterValues) => void>();
  renderHarness(onSubmit);
  fillValidValues();
  expect(findNode<HTMLButtonElement>('#showcase-reminder').getAttribute('aria-pressed')).toBe('true');
  await act(async () => {
    findNode<HTMLButtonElement>('button[type="submit"]').click();
    await Promise.resolve();
  });
  expect(onSubmit).toHaveBeenCalledExactlyOnceWith({
    team: '기획',
    priority: 'urgent',
    date: '2026-12-12',
    time: '13:30',
    isReminder: true,
    note: showcaseFixtureObj.editorSeed,
  });
});

test('forwards combobox and date errors to focusable controls and focuses the first invalid field', async () => {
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
  expect(container.textContent).toContain('목록에서 팀을 선택해 주세요.');
  expect(container.textContent).toContain('날짜를 입력해 주세요.');
  expect(findNode<HTMLInputElement>('#showcase-team').getAttribute('aria-invalid')).toBe('true');
  expect(document.activeElement?.id).toBe('showcase-team');
});

/**
 * @description 라디오 그룹과 눌림 버튼이 항상 제출 오류를 받는 시험 폼
 * @returns 오류 안내 위치를 확인하는 시험 폼
 * @throws 없음
 */
const ChoiceErrorHarness = (): JSX.Element => {
  const validate = useValidation('choice-error-form');
  const reminderRef = useRef<HTMLButtonElement>(null);
  const form = useAppForm({
    formId: 'choice-error-form',
    defaultValues: { priority: 'normal', isReminder: false },
    validators: { onSubmit: () => ({ fields: { priority: '우선순위 오류', isReminder: '리마인더 오류' } }) },
    onSubmitInvalid: ({ formApi }) => validate(false, getFieldError(formApi, 'isReminder'), reminderRef),
  });
  return (
    <form.AppForm>
      <form
        id="choice-error-form"
        onSubmit={(event) => {
          event.preventDefault();
          void submitAppForm(form);
        }}
      >
        <form.AppField name="priority">
          {(field) => (
            <field.Radiobox id="choice-priority" label="우선순위" options={showcaseFixtureObj.priorityOptionList} />
          )}
        </form.AppField>
        <form.AppField name="isReminder">
          {(field) => <field.CheckButton id="choice-reminder" ref={reminderRef} label="리마인더" />}
        </form.AppField>
        <form.SubmitButton label="저장" />
      </form>
    </form.AppForm>
  );
};

test.each([
  ['in place', false],
  ['by the dialog', true],
])('radio group and check button errors are announced once %s and stay linked', async (_place, hasHost) => {
  act(() =>
    root.render(
      hasHost ? (
        <ValidationHost>
          <ChoiceErrorHarness />
        </ValidationHost>
      ) : (
        <ChoiceErrorHarness />
      ),
    ),
  );
  await act(async () => findNode<HTMLButtonElement>('button[type="submit"]').click());
  expect(container.querySelectorAll('dialog[open]')).toHaveLength(hasHost ? 1 : 0);
  for (const [controlId, errorId, message] of [
    ['choice-priority-normal', 'choice-priority-error', '우선순위 오류'],
    ['choice-reminder', 'choice-reminder-error', '리마인더 오류'],
  ]) {
    const error = findNode(`#${errorId}`);
    expect(error.textContent).toBe(message);
    expect(error.hidden).toBe(hasHost);
    expect(error.getAttribute('role')).toBe(hasHost ? null : 'alert');
    expect(findNode(`#${controlId}`).getAttribute('aria-describedby')).toBe(errorId);
  }
});
