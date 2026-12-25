/**
 * 파일명: src/features/auth/parseLogin.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 로그인 요청 본문 선택
 */

import type { RequestParts } from '../../lib/api/client.ts';
import type { zod } from '../../lib/schema.ts';
import type { loginValidation } from './loginValidation.ts';

/**
 * @description 로그인 본문에서 계정·암호·로그인 유지 선택
 * @param request - 로그인 입력
 * @returns 로그인 본문
 * @throws 없음
 */
const parseLogin = (request: { body: zod.output<typeof loginValidation> }): RequestParts => {
  const { username, password, rememberMe } = request.body;
  return { body: { username, password, rememberMe } };
};

export { parseLogin };
