/**
 * 파일명: src/features/auth/parseReset.ts
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 비밀번호 재설정 본문 선택
 */

import type { RequestParts } from '../../lib/api/client.ts';
import type { zod } from '../../lib/schema.ts';
import type { resetValidation } from './resetValidation.ts';

/** 비밀번호 재설정 입력. 토큰은 입력란이 아니라 링크 저장소에서 받음 */
interface ResetRequest {
  /** 검증한 폼 값 */
  body: zod.output<typeof resetValidation>;
  /** 메일 링크의 일회용 토큰 */
  resetToken: string;
}

/**
 * @description 재설정 토큰과 새 비밀번호 선택
 * @param request - 비밀번호 재설정 입력
 * @returns 비밀번호 재설정 본문
 * @throws 없음
 */
const parseReset = (request: ResetRequest): RequestParts => ({
  body: { token: request.resetToken, newPassword: request.body.newPassword },
});

export { parseReset };
