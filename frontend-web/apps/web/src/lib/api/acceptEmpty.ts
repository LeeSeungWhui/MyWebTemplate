/**
 * 파일명: src/lib/api/acceptEmpty.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 쿠키 처리로 끝나는 작업의 빈 응답 판정
 */

import type { HttpReply } from './client.ts';

/**
 * @description 쿠키 처리로 종료되는 작업의 빈 응답 판정
 * @param reply - 세션 작업 응답
 * @returns 없음
 * @throws 204 외의 상태 거절
 */
const acceptEmpty = (reply: HttpReply): void => {
  if (reply.status !== 204) throw new Error('Invalid session response');
};

export { acceptEmpty };
