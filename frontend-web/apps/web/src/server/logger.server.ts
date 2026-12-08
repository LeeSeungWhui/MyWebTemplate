/**
 * 파일명: src/server/logger.server.ts
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: BFF 실패 원문을 제외한 서비스 상태 이벤트
 */

import '@tanstack/react-start/server-only';

type BffFailure = 'hop-unavailable' | 'upstream-unavailable' | 'invalid-upstream-response';

/** @description 원본 예외, 경로, 요청 헤더와 자격을 제외한 오류 기록 */
function logBffFailure(event: BffFailure): void {
  console.warn(`myweb:bff:${event}`);
}

export { logBffFailure };
