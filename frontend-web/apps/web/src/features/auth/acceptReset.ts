/**
 * 파일명: src/features/auth/acceptReset.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 비밀번호 재설정 완료 판정
 */

import type { HttpReply } from '../../lib/api/client.ts';
import { readSuccess } from '../../lib/api/readSuccess.ts';

/**
 * @description 재설정 완료 확인
 * @param reply - 재설정 응답
 * @returns 없음
 * @throws 완료되지 않은 응답 거절
 */
const acceptReset = (reply: HttpReply): void => {
  if (readSuccess(reply).result.completed !== true) throw new Error('Invalid password reset');
};

export { acceptReset };
