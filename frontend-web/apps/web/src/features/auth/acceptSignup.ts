/**
 * 파일명: src/features/auth/acceptSignup.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 가입 응답의 사용자 표시 정보 판정
 */

import type { HttpReply } from '../../lib/api/client.ts';
import { readSuccess } from '../../lib/api/readSuccess.ts';

/**
 * @description 가입 성공과 사용자 표시 정보 확인
 * @param reply - 가입 응답
 * @returns 없음
 * @throws 잘못된 가입 결과 거절
 */
const acceptSignup = (reply: HttpReply): void => {
  const { userId, userNm } = readSuccess(reply, 201).result;
  if (typeof userId !== 'string' || typeof userNm !== 'string') throw new Error('Invalid signup');
};

export { acceptSignup };
