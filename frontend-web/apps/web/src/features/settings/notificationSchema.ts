/**
 * 파일명: src/features/settings/notificationSchema.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 알림 선호 저장 검증 계약
 */

import { zod } from '../../lib/schema.ts';

const notificationSchema = zod.object({
  emailNotifyYn: zod.boolean(),
  smsNotifyYn: zod.boolean(),
  pushNotifyYn: zod.boolean(),
});

export { notificationSchema };
