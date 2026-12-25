/**
 * 파일명: src/features/auth/resetValidation.ts
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 재설정 화면의 새 비밀번호 입력 검사
 */

import { zod } from '../../lib/schema.ts';
import { passwordField } from './passwordField.ts';

const resetValidation = zod.object({
  newPassword: passwordField('비밀번호'),
});

export { resetValidation };
