/**
 * 파일명: src/features/auth/parseSignup.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 가입 요청 본문과 재시도 키 선택
 */

import type { RequestParts, RetryKey } from '../../lib/api/client.ts';
import type { zod } from '../../lib/schema.ts';
import type { signupValidation } from './signupValidation.ts';

/**
 * @description 가입 본문과 재시도 키 선택
 * @param request - 가입 입력
 * @returns 가입 요청
 * @throws 없음
 */
const parseSignup = (request: { body: zod.output<typeof signupValidation>; headers?: RetryKey }): RequestParts => {
  const { userNm, emailTxt, password } = request.body;
  return { body: { userNm, emailTxt, password }, idempotencyKey: request.headers?.['Idempotency-Key'] };
};

export { parseSignup };
