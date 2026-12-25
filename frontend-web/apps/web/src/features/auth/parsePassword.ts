/**
 * 파일명: src/features/auth/parsePassword.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 비밀번호 변경 본문 선택
 */

import type { RequestParts } from '../../lib/api/client.ts';

/**
 * @description 확인용 값 없이 비밀번호 변경 정보 선택
 * @param request - 현재·새 비밀번호
 * @returns 비밀번호 변경 본문
 * @throws 없음
 */
const parsePassword = (request: { body: { currentPassword: string; newPassword: string } }): RequestParts => {
  const { currentPassword, newPassword } = request.body;
  return { body: { currentPassword, newPassword } };
};

export { parsePassword };
