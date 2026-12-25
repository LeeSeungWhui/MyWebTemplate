/**
 * 파일명: src/features/auth/parseReset.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 비밀번호 재설정 본문 선택
 */

import type { RequestParts } from '../../lib/api/client.ts';
import type { zod } from '../../lib/schema.ts';
import type { resetValidation } from './resetValidation.ts';

/**
 * @description 재설정 토큰과 새 비밀번호 선택
 * @param request - 비밀번호 재설정 입력
 * @returns 비밀번호 재설정 본문
 * @throws 없음
 */
const parseReset = (request: { body: zod.output<typeof resetValidation> }): RequestParts => {
  const { token, newPassword } = request.body;
  return { body: { token, newPassword } };
};

export { parseReset };
