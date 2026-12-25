/**
 * 파일명: src/features/auth/loginValidation.ts
 * 작성자: LSH
 * 갱신일: 2026-12-16
 * 설명: 로그인 자격 입력 검사
 */

import { zod } from '../../lib/schema.ts';
import { emailField } from './emailField.ts';

const loginValidation = zod.object({
  username: emailField,
  password: zod.string().min(8, '비밀번호를 8자 이상 입력해 주세요.').max(4096),
  rememberMe: zod.boolean(),
});

export { loginValidation };
