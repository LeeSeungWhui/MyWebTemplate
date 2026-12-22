/**
 * 파일명: src/features/settings/notificationSchema.ts
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 알림 선호 저장 검증 계약
 */

import { zod } from '../../lib/schema';

const notificationSchema = zod.object({
  notifyEmail: zod.boolean(),
  notifySms: zod.boolean(),
  notifyPush: zod.boolean(),
});

export { notificationSchema };
