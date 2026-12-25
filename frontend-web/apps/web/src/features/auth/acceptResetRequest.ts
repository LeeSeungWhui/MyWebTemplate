/**
 * 파일명: src/features/auth/acceptResetRequest.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 재설정 링크 요청의 접수 판정
 */

import type { HttpReply } from '../../lib/api/client.ts';
import { readSuccess } from '../../lib/api/readSuccess.ts';

/**
 * @description 재설정 요청 접수 확인
 * @param reply - 재설정 링크 요청 응답
 * @returns 없음
 * @throws 접수되지 않은 응답 거절
 */
const acceptResetRequest = (reply: HttpReply): void => {
  if (readSuccess(reply).result.accepted !== true) throw new Error('Invalid reset request');
};

export { acceptResetRequest };
