/**
 * 파일명: src/lib/api/readSuccess.ts
 * 작성자: LSH
 * 갱신일: 2026-12-16
 * 설명: HTTP 상태와 공개 성공 봉투의 최소 검사
 */

import type { HttpReply } from './client.ts';
import { type JsonObject, readObject } from './readObject.ts';

/** 화면에 넘길 성공값 */
interface Success<T> {
  /** 성공 표시 */
  status: true;
  /** 서버 안내 */
  message: string;
  /** 작업별로 확인한 응답 */
  result: T;
  /** 선택적인 요청 추적 식별자 */
  requestId?: string | null;
}

/**
 * @description HTTP 성공 상태와 공통 필드 확인 후 작업별 검사 대상 추출
 * @param reply - 전송 응답
 * @param expectedStatus - 해당 작업의 성공 상태
 * @returns 공통 정보와 미검증 결과 객체
 * @throws 상태 또는 필수 키 오류
 */
const readSuccess = (reply: HttpReply, expectedStatus = 200): Success<JsonObject> => {
  const { status, message, result: responseValue, requestId } = readObject(reply.payload);
  if (reply.status !== expectedStatus || status !== true || typeof message !== 'string')
    throw new Error('Invalid success response');
  if (requestId != null && typeof requestId !== 'string') throw new Error('Invalid request ID');
  return { status, message, result: readObject(responseValue), requestId };
};

export type { Success };
export { readSuccess };
