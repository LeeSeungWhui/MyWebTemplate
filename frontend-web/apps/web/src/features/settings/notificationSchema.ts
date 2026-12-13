/**
 * 파일명: src/features/settings/notificationSchema.ts
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 알림 선호 저장 검증 계약
 */

import { z } from '../../lib/schema';

const notificationSchema = z.object({
  notifyEmail: z.boolean(),
  notifySms: z.boolean(),
  notifyPush: z.boolean(),
});

export { notificationSchema };
