/**
 * 파일명: src/form/focusInvalidField.ts
 * 작성자: LSH
 * 갱신일: 2026-12-13
 * 설명: 제출 실패 뒤 폼 안의 첫 오류 필드로 포커스를 옮기는 도우미
 */

/**
 * @description 렌더링 뒤 폼 범위의 첫 aria-invalid 필드로 포커스를 이동하는 함수
 * @param formId - 대상 폼 요소 식별자
 * @returns 없음
 * @throws 없음
 */
const focusInvalidField = (formId: string): void => {
  requestAnimationFrame(() => {
    const formElement = document.getElementById(formId);
    if (!formElement) return;
    for (const invalidField of formElement.querySelectorAll<HTMLElement>('[aria-invalid="true"]')) {
      if (invalidField.matches(':disabled, input[type="hidden"]')) continue;
      if (invalidField.closest('[inert], [hidden], [aria-hidden="true"], [aria-disabled="true"]')) continue;
      const style = getComputedStyle(invalidField);
      if (style.display === 'none' || style.visibility === 'hidden' || style.visibility === 'collapse') continue;
      invalidField.focus();
      if (document.activeElement === invalidField) return;
    }
  });
};

export { focusInvalidField };
