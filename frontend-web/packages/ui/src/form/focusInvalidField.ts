/**
 * 파일명: src/form/focusInvalidField.ts
 * 작성자: LSH
 * 갱신일: 2026-12-16
 * 설명: 제출한 폼의 지정 오류 필드 또는 첫 초점 가능 오류로 이동
 */

import type { RefObject } from 'react';
import { canFocusField } from './canFocusField.ts';

/**
 * @description 렌더링과 모달 닫기 뒤 동일한 폼의 오류 필드로 초점 이동
 * @param formId - 제출한 폼 식별자
 * @param targetRef - 선택적으로 지정한 필드
 * @returns 없음
 * @throws 없음
 */
const focusInvalidField = (formId: string, targetRef?: RefObject<HTMLElement | null>): void => {
  const formElement = document.getElementById(formId);
  const focusTarget = targetRef?.current;
  requestAnimationFrame(() => {
    if (!formElement?.isConnected || document.getElementById(formId) !== formElement) return;
    if (targetRef) {
      if (
        focusTarget &&
        focusTarget === targetRef.current &&
        focusTarget.closest('form')?.id === formId &&
        canFocusField(focusTarget)
      )
        focusTarget.focus();
      return;
    }
    for (const invalidField of formElement.querySelectorAll<HTMLElement>('[aria-invalid="true"]')) {
      if (!canFocusField(invalidField)) continue;
      invalidField.focus();
      if (document.activeElement === invalidField) return;
    }
  });
};

export { focusInvalidField };
