/**
 * 파일명: src/form/useAppForm.ts
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 공용 제어 컴포넌트를 등록한 단일 TanStack Form 팩토리
 */

import { createFormHook, createFormHookContexts } from '@tanstack/react-form';
import { FormCheckbox } from './FormCheckbox';
import { FormInput } from './FormInput';
import { FormNumberInput } from './FormNumberInput';
import { FormSelect } from './FormSelect';
import { FormSwitch } from './FormSwitch';
import { FormTextarea } from './FormTextarea';
import { firstFieldError } from './firstFieldError';
import { focusInvalidField } from './focusInvalidField';
import { SubmitButton } from './SubmitButton';

const formFactoryContexts = createFormHookContexts();
const formHookFactory = createFormHook({
  fieldComponents: {
    Checkbox: FormCheckbox,
    Input: FormInput,
    NumberInput: FormNumberInput,
    Select: FormSelect,
    Switch: FormSwitch,
    Textarea: FormTextarea,
  },
  formComponents: { SubmitButton },
  fieldContext: formFactoryContexts.fieldContext,
  formContext: formFactoryContexts.formContext,
});
const fieldContext = formFactoryContexts.fieldContext;
const formContext = formFactoryContexts.formContext;
const useFieldContext = formFactoryContexts.useFieldContext;
const useFormContext = formFactoryContexts.useFormContext;
const useAppForm = formHookFactory.useAppForm;
const extendForm = formHookFactory.extendForm;

export {
  extendForm,
  fieldContext,
  firstFieldError,
  focusInvalidField,
  formContext,
  useAppForm,
  useFieldContext,
  useFormContext,
};
