/**
 * 파일명: src/form/formContexts.ts
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 폼 팩토리와 입력 어댑터가 함께 쓰는 단일 폼·필드 문맥
 */

import { createFormHookContexts } from '@tanstack/react-form';

const formHookContexts = createFormHookContexts();
const fieldContext = formHookContexts.fieldContext;
const formContext = formHookContexts.formContext;
const useFieldContext = formHookContexts.useFieldContext;
const useFormContext = formHookContexts.useFormContext;

export { fieldContext, formContext, useFieldContext, useFormContext };
