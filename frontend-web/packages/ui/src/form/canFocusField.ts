/**
 * 파일명: src/form/canFocusField.ts
 * 작성자: LSH
 * 갱신일: 2026-12-16
 * 설명: 제출 오류의 안내와 초점 이동 대상 판정
 */

/**
 * @description 숨김·비활성 요소와 그 하위 항목을 제외한 초점 가능 여부 판정
 * @param field - 오류가 있는 입력
 * @returns 초점 이동 가능 여부
 * @throws 없음
 */
const canFocusField = (field: HTMLElement): boolean => {
  if (!field.isConnected || field.matches(':disabled, input[type="hidden"]')) return false;
  if (field.closest('[inert], [hidden], [aria-hidden="true"], [aria-disabled="true"], dialog:not([open])'))
    return false;
  for (let parent: HTMLElement | null = field; parent; parent = parent.parentElement) {
    const style = getComputedStyle(parent);
    if (style.display === 'none' || style.visibility === 'hidden' || style.visibility === 'collapse') return false;
  }
  return true;
};

export { canFocusField };
