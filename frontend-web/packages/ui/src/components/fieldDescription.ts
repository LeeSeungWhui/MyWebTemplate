/**
 * 파일명: src/components/fieldDescription.ts
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 입력 안내와 필드 오류를 결합한 접근성 설명 식별자
 */

/**
 * @description 호출자 안내와 필드 오류를 함께 가리키는 접근성 설명 ID
 * @param id - 입력 식별자
 * @param error - 필드 오류 문구
 * @param description - 호출자가 지정한 설명 식별자
 * @returns 결합된 설명 식별자, 지정된 설명이 없으면 미지정
 * @throws 없음
 */
const fieldDescription = (id: string, error?: string, description?: string): string | undefined => {
  if (!error) return description;
  return description ? `${description} ${id}-error` : `${id}-error`;
};

export { fieldDescription };
