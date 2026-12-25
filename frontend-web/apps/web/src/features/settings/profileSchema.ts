/**
 * 파일명: src/features/settings/profileSchema.ts
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 프로필 이름 저장 검증 계약
 */

import { zod } from '../../lib/schema.ts';

const profileSchema = zod.object({
  userNm: zod.string().trim().min(2, '이름을 2자 이상 입력해 주세요.').max(80, '이름은 80자 이하로 입력해 주세요.'),
});

export { profileSchema };
