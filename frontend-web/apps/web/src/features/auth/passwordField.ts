/**
 * 파일명: src/features/auth/passwordField.ts
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 인증 화면 공통 비밀번호 입력 스키마
 */

import { zod } from '../../lib/schema.ts';

const passwordField = zod
  .string()
  .min(8, '비밀번호를 8자 이상 입력해 주세요.')
  .max(256, '비밀번호는 256자 이하로 입력해 주세요.');

export { passwordField };
