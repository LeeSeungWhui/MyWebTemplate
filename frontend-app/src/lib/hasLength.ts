/**
 * 파일명: src/lib/hasLength.ts
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: Backend와 같은 유니코드 문자 단위의 길이 검사
 */

/**
 * @description 이모지도 한 자로 세는 길이 검사기
 * @param min - 허용하는 최소 문자 수
 * @param max - 허용하는 최대 문자 수
 * @returns 문자열의 길이가 범위 안인지 판정하는 함수
 * @throws 없음
 */
const hasLength = (min: number, max: number) => (value: string) => {
  const { length } = Array.from(value);
  return length >= min && length <= max;
};

export { hasLength };
