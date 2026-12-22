/**
 * 파일명: src/form/useAppForm.ts
 * 작성자: LSH
 * 갱신일: 2026-12-22
 * 설명: 공용 제어 컴포넌트를 등록한 단일 TanStack Form 팩토리
 */

import { type AnyFormApi, createFormHook, createFormHookContexts } from '@tanstack/react-form';
import { validationDescriptionContext } from '../components/validationDescriptionContext';
import { FormCheckbox } from './FormCheckbox';
import { FormInput } from './FormInput';
import { FormNumberInput } from './FormNumberInput';
import { FormSelect } from './FormSelect';
import { FormSwitch } from './FormSwitch';
import { FormTextarea } from './FormTextarea';
import { firstFieldError } from './firstFieldError';
import { focusInvalidField } from './focusInvalidField';
import { getFieldError } from './getFieldError';
import { SubmitButton } from './SubmitButton';
import { useValidation } from './useValidation';
import { useValidationDescription } from './useValidationDescription';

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

/**
 * @description 이전 제출의 필드 오류로 폼 검증이 생략되지 않도록 제출 오류만 비우고 현재 값으로 검증
 * @param form - 제출할 TanStack 폼
 * @returns 검증과 제출 처리 완료
 * @throws 제출 처리 오류 전파
 */
const submitAppForm = (form: AnyFormApi): Promise<void> => {
  if (!form.state.isFieldsValid) form.setErrorMap({ onSubmit: { fields: {} } });
  return form.handleSubmit();
};

export {
  extendForm,
  fieldContext,
  firstFieldError,
  focusInvalidField,
  formContext,
  getFieldError,
  submitAppForm,
  useAppForm,
  useFieldContext,
  useFormContext,
  useValidation,
  useValidationDescription,
  validationDescriptionContext,
};
