/**
 * 파일명: src/form/useValidationDescription.ts
 * 작성자: LSH
 * 갱신일: 2026-12-16
 * 설명: 제출 오류 안내는 한 번만 표시하고 입력의 접근성 설명 유지
 */

import type { AnyFieldApi } from '@tanstack/react-form';
import { useContext } from 'react';
import { validationContext } from './validationContext.ts';

/** 폼 입력의 오류 안내와 포커스 이탈 처리 */
interface ValidationDescription {
  /** 화면에 중복 표시하지 않고 설명만 유지할지 여부 */
  isDescriptionOnly: boolean;
  /** 해당 폼의 오류 창에 초점을 넘길 때만 제출 오류를 보존 */
  onBlur: (() => void) | undefined;
}

/**
 * @description 대화상자로 초점이 이동할 때 TanStack의 입력 이탈 검증이 제출 오류를 지우지 않도록 처리
 * @param field - 현재 폼의 검증 필드
 * @returns 오류 설명 여부와 일반 입력 이탈 처리
 * @throws 없음
 */
const useValidationDescription = (field: AnyFieldApi): ValidationDescription => {
  const validation = useContext(validationContext);
  const keepSubmitError = validation?.formId === field.form.formId && field.state.meta.errorMap.onSubmit !== undefined;
  return {
    isDescriptionOnly: Boolean(validation && field.state.meta.errors.length),
    onBlur: keepSubmitError ? undefined : field.handleBlur,
  };
};

export { useValidationDescription };
