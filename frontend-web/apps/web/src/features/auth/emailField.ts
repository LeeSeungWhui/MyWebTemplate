/**
 * 파일명: src/features/auth/emailField.ts
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 인증 화면 공통 이메일 입력 스키마
 */

import { zod } from '../../lib/schema.ts';

const emailField = zod
  .string()
  .trim()
  .max(254, '이메일은 254자 이하로 입력해 주세요.')
  .pipe(zod.email('올바른 이메일 주소를 입력해 주세요.'));

export { emailField };
