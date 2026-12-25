/**
 * 파일명: src/form/useValidation.ts
 * 작성자: LSH
 * 갱신일: 2026-12-16
 * 설명: 이미 판정된 폼 검사 결과를 한 번 안내하고 선택한 필드로 복귀
 */

import { type RefObject, useContext, useRef } from 'react';
import { canFocusField } from './canFocusField.ts';
import { focusInvalidField } from './focusInvalidField.ts';
import { validationContext } from './validationContext.ts';

/** 화면에서 순서대로 호출하는 입력 오류 안내 */
interface ValidateField {
  /** 검사 통과 여부·안내·선택한 대상 */
  (isValid: boolean, message?: string, targetRef?: RefObject<HTMLElement | null>): boolean;
}

/**
 * @description 값 재검사 없이 첫 실패를 안내하고 대화상자 종료 후 원래 입력으로 복귀
 * @param formId - 제출한 폼 식별자
 * @returns 다음 필드를 확인해도 되는지 알려 주는 함수
 * @throws 없음
 */
const useValidation = (formId: string): ValidateField => {
  const showValidation = useContext(validationContext)?.show;
  const deferredNoticeRef = useRef<(() => void) | null>(null);
  return (isValid, message, targetRef) => {
    if (isValid) return true;
    const formElement = document.getElementById(formId);
    const focusTarget = targetRef?.current;
    const eligible =
      !targetRef || Boolean(focusTarget && focusTarget.closest('form')?.id === formId && canFocusField(focusTarget));
    if (!showValidation) {
      if (eligible) focusInvalidField(formId, targetRef);
      return !eligible;
    }

    /**
     * @description 같은 폼과 같은 입력이 남은 경우에만 닫은 뒤 이동
     * @returns 없음
     * @throws 없음
     */
    const restoreFocus = (): void => {
      if (
        !eligible ||
        !formElement?.isConnected ||
        document.getElementById(formId) !== formElement ||
        targetRef?.current !== focusTarget
      )
        return;
      focusInvalidField(formId, targetRef);
    };
    const description = message || '입력한 내용을 확인해 주세요.';
    if (!eligible) {
      // 이번 제출에서 안내할 수 있는 다른 필드를 우선하고, 없으면 이 오류만 안내한다.
      if (deferredNoticeRef.current) return true;
      deferredNoticeRef.current = () => {
        if (!formElement || formElement.isConnected) showValidation(formId, description, restoreFocus);
      };
      queueMicrotask(() => {
        const showDeferred = deferredNoticeRef.current;
        deferredNoticeRef.current = null;
        showDeferred?.();
      });
      return true;
    }
    deferredNoticeRef.current = null;
    showValidation(formId, description, restoreFocus);
    return false;
  };
};

export { useValidation };
