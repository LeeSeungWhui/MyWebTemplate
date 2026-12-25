/**
 * 파일명: src/features/auth/resetValidation.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 재설정 링크와 새 비밀번호 입력 검사
 */

import { zod } from '../../lib/schema.ts';
import { passwordField } from './passwordField.ts';

const resetValidation = zod.object({
  token: zod.string().min(1, '유효한 재설정 링크가 필요합니다.'),
  newPassword: passwordField('비밀번호'),
});

export { resetValidation };
