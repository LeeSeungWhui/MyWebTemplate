/**
 * 파일명: src/features/auth/loginValidation.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 로그인 자격 입력 검사
 */

import { zod } from '../../lib/schema.ts';
import { emailField } from './emailField.ts';
import { passwordField } from './passwordField.ts';

const loginValidation = zod.object({
  username: emailField,
  password: passwordField('비밀번호'),
  rememberMe: zod.boolean(),
});

export { loginValidation };
