/**
 * 파일명: src/features/auth/nameField.ts
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 가입과 프로필 화면이 함께 쓰는 표시 이름 입력 스키마
 */

import { zod } from '../../lib/schema.ts';

const nameField = zod
  .string()
  .trim()
  .min(2, '이름을 2자 이상 입력해 주세요.')
  .max(80, '이름은 80자 이하로 입력해 주세요.');

export { nameField };
