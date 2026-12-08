/**
 * 파일명: src/routes/_protected/dashboard/settings/-loader.ts
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 설정 탭 검색 계약과 프로필 Query 사전 조회
 */

import type { ApiRouteContext } from '../../../../lib/api/client';
import { getMyProfileApiV1ProfileMeGetOptions } from '../../../../lib/api/generated/@tanstack/react-query.gen';
import { z } from '../../../../lib/schema';

const settingsTabSchema = z.enum(['profile', 'notifications', 'security']);
const settingsSearchSchema = z.object({ tab: settingsTabSchema.optional().catch('profile') });
type SettingsSearch = z.output<typeof settingsSearchSchema>;
type SettingsTab = z.output<typeof settingsTabSchema>;

/** @description 프로필 또는 알림 탭에만 동일한 SDK Query 사전 적재 */
async function loadSettings({
  context,
  deps,
}: {
  context: ApiRouteContext;
  deps: SettingsSearch;
}): Promise<void> {
  if (deps.tab !== 'security') {
    await context.queryClient.ensureQueryData(
      getMyProfileApiV1ProfileMeGetOptions({ client: context.apiClient }),
    );
  }
}

export type { SettingsTab };
export { loadSettings, settingsSearchSchema };
