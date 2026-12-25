/**
 * 파일명: src/features/settings/profileSchema.ts
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 프로필 이름 저장 검증 계약
 */

import { zod } from '../../lib/schema.ts';
import { nameField } from '../auth/nameField.ts';

const profileSchema = zod.object({
  userNm: nameField,
});

export { profileSchema };
