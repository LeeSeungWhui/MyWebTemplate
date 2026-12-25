/**
 * 파일명: src/features/auth/acceptPassword.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 비밀번호 변경 완료 판정
 */

import type { HttpReply } from '../../lib/api/client.ts';
import { readSuccess } from '../../lib/api/readSuccess.ts';

/**
 * @description 비밀번호 변경 완료 확인
 * @param reply - 비밀번호 변경 응답
 * @returns 없음
 * @throws 변경되지 않은 응답 거절
 */
const acceptPassword = (reply: HttpReply): void => {
  if (readSuccess(reply).result.changed !== true) throw new Error('Invalid password change');
};

export { acceptPassword };
