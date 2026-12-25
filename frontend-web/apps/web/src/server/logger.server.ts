/**
 * 파일명: src/server/logger.server.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: BFF 실패 원문을 제외한 서비스 상태 이벤트
 */

import '@tanstack/react-start/server-only';

/** BFF 실패 이벤트 값 */
interface BffFailureValue {
  /** 승인된 실패 이벤트 이름 */
  event:
    | 'hop-unavailable'
    | 'upstream-unavailable'
    | 'upstream-timeout'
    | 'invalid-upstream-response'
    | 'unsafe-upstream-error';
}

/**
 * @description 원본 예외, 경로, 요청 헤더와 자격을 제외한 오류 기록
 * @param bffFailureEvent - 승인된 실패 이벤트 이름
 * @returns 없음
 * @throws 없음
 */
const logBffFailure = (bffFailureEvent: BffFailureValue['event']): void => {
  console.warn(`myweb:bff:${bffFailureEvent}`);
};

export { logBffFailure };
