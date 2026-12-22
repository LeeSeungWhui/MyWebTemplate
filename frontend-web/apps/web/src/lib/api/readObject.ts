/**
 * 파일명: src/lib/api/readObject.ts
 * 작성자: LSH
 * 갱신일: 2026-12-16
 * 설명: JSON 객체 경계에서 배열과 잘못된 기본값 거절
 */

/** 검증 전 JSON 객체 */
interface JsonObject {
  /** 판정 전 속성 */
  [field: string]: unknown;
}

/**
 * @description 배열과 null을 제외한 JSON 객체 판정
 * @param value - 판정할 값
 * @returns 객체 여부
 * @throws 없음
 */
const isObject = (value: unknown): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * @description 속성을 읽기 전 JSON 객체 여부 확인
 * @param value - 검증 전 JSON 값
 * @returns 속성 값이 아직 검증되지 않은 객체
 * @throws 객체 이외의 값 거절
 */
const readObject = (value: unknown): JsonObject => {
  if (!isObject(value)) throw new Error('Invalid JSON object');
  return value;
};

export type { JsonObject };
export { readObject };
