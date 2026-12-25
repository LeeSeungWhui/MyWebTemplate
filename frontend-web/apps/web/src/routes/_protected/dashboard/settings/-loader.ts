/**
 * 파일명: src/routes/_protected/dashboard/settings/-loader.ts
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 설정 탭 검색 계약과 프로필 Query 사전 조회
 */

import { GET_PROFILE } from '../../../../features/settings/profileOperations.ts';
import type { ApiRouteContext } from '../../../../lib/api/client.ts';
import * as Api from '../../../../lib/api/index.ts';
import { zod } from '../../../../lib/schema.ts';

const settingsSearchSchema = zod.object({
  tab: zod.enum(['profile', 'notifications', 'security']).optional().catch('profile'),
});

/** 설정 검색 상태 계약 */
interface SettingsSearch {
  /** 정규화된 설정 탭 또는 기본값 미지정 */
  tab?: 'profile' | 'notifications' | 'security';
}

/**
 * @description 프로필 또는 알림 탭에만 동일한 업무 요청 조회를 사전 적재
 * @param props - 라우터 요청 문맥과 정규화된 탭
 * @returns 없음
 * @throws 조회 실패 시 네트워크 또는 권한 예외 전파
 */
const loadSettings = async ({ context, deps }: { context: ApiRouteContext; deps: SettingsSearch }): Promise<void> => {
  if ((deps.tab ?? 'profile') === 'security') return;
  await Api.loadData(context, GET_PROFILE);
};

export type { SettingsSearch };
export { loadSettings, settingsSearchSchema };
