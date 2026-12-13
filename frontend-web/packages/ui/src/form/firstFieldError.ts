/**
 * 파일명: src/form/firstFieldError.ts
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 필드 오류 목록에서 화면에 표시할 첫 메시지를 고르는 도우미
 */

/**
 * @description 문자열 또는 message 속성 객체에서 첫 표시 문구를 고르는 함수
 * @param errors - 필드 검증 오류 목록
 * @returns 첫 표시 문구, 없으면 미지정
 * @throws 없음
 */
const firstFieldError = (errors: readonly unknown[]): string | undefined => {
  for (const fieldError of errors) {
    if (typeof fieldError === 'string') return fieldError;
    if (
      typeof fieldError === 'object' &&
      fieldError !== null &&
      'message' in fieldError &&
      typeof fieldError.message === 'string'
    ) {
      return fieldError.message;
    }
  }
  return undefined;
};

export { firstFieldError };
