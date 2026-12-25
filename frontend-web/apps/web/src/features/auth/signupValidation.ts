/**
 * 파일명: src/features/auth/signupValidation.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 가입 입력과 표시 이름 정리
 */

import { zod } from '../../lib/schema.ts';
import { emailField } from './emailField.ts';
import { passwordField } from './passwordField.ts';

const signupValidation = zod.object({
  userNm: zod.string().trim().min(2, '이름을 2자 이상 입력해 주세요.').max(80, '이름은 80자 이하로 입력해 주세요.'),
  emailTxt: emailField,
  password: passwordField('비밀번호'),
});

export { signupValidation };
