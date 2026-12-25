/**
 * 파일명: src/lib/api/describeApiError.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 중앙 알람과 화면 안내가 함께 쓰는 오류 표시 문구
 */

import { extractApiError } from './extractApiError.ts';

/**
 * @description 서버 문구를 그대로 두고 제한 해제까지 남은 시간과 요청 추적 정보를 다음 줄에 추가
 * @param error - 원인 불명 예외 또는 추출한 오류 표시 계약
 * @returns 줄바꿈으로 나눈 표시 문구. 취소된 요청은 빈 문자열
 * @throws 없음
 */
const describeApiError = (error: unknown): string => {
  const { code, message, httpStatus, retryAfter, requestId, isCanceled } = extractApiError(error);
  if (isCanceled) return '';
  const lineList = [message];
  if (httpStatus === 429 && retryAfter !== undefined) lineList.push(`${retryAfter}초 후 다시 시도해 주세요.`);
  if (requestId) lineList.push(`오류 코드 ${code} · 요청 ID ${requestId}`);
  return lineList.join('\n');
};

export { describeApiError };
