/**
 * 파일명: src/features/auth/isAuthenticated.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 세션 확인 응답에서 회원 여부만 승인
 */

import type { HttpReply } from '../../lib/api/client.ts';
import { readObject } from '../../lib/api/readObject.ts';

/**
 * @description 회원 표시 값만 승인
 * @param reply - 세션 확인 응답
 * @returns 회원 여부
 * @throws 비정상 상태·회원 표시 거절
 */
const isAuthenticated = (reply: HttpReply): boolean => {
  const { authenticated } = readObject(reply.payload);
  if (reply.status !== 200 || typeof authenticated !== 'boolean') throw new Error('Invalid session');
  return authenticated;
};

export { isAuthenticated };
