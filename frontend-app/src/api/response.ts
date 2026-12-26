/**
 * 파일명: src/api/response.ts
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 공개 API 응답의 공통 봉투 확인
 */

import { badResponse, Failure } from '../lib/failure.ts';

/**
 * @description 배열과 null을 뺀 객체 판정
 * @param value - 확인할 값
 * @returns 키로 읽을 수 있는 객체인지 여부
 * @throws 없음
 */
const isObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

/**
 * @description 성공 봉투의 결과 객체
 * @param payload - 해석한 JSON 응답
 * @returns 작업별로 다시 확인할 result
 * @throws 성공 봉투가 아닌 경우 Failure
 */
const success = (payload: unknown) => {
  if (
    !isObject(payload) ||
    payload.status !== true ||
    typeof payload.message !== 'string' ||
    (payload.requestId != null && typeof payload.requestId !== 'string') ||
    !isObject(payload.result)
  )
    throw new Failure(badResponse);
  return { result: payload.result };
};

export { isObject, success };
