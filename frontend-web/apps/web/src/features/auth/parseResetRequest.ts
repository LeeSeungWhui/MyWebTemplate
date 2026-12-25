/**
 * 파일명: src/features/auth/parseResetRequest.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 비밀번호 재설정 링크 요청 본문 선택
 */

import type { RequestParts } from '../../lib/api/client.ts';
import type { zod } from '../../lib/schema.ts';
import type { requestValidation } from './requestValidation.ts';

/**
 * @description 비밀번호 재설정 링크 요청 주소 선택
 * @param request - 이메일 입력
 * @returns 재설정 요청 본문
 * @throws 없음
 */
const parseResetRequest = (request: { body: zod.output<typeof requestValidation> }): RequestParts => ({
  body: { email: request.body.email },
});

export { parseResetRequest };
