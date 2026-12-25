/**
 * 파일명: src/features/auth/signupValidation.ts
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 가입 입력과 표시 이름 정리
 */

import { zod } from '../../lib/schema.ts';
import { emailField } from './emailField.ts';
import { nameField } from './nameField.ts';
import { passwordField } from './passwordField.ts';

const signupValidation = zod.object({
  userNm: nameField,
  emailTxt: emailField,
  password: passwordField('비밀번호'),
});

export { signupValidation };
