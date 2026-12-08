/**
 * 파일명: src/routes/_protected/dashboard/-loader.ts
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 대시보드 요약 및 최근 업무의 생성 SDK 조회 계약
 */

import { dashboardIssueKey, safeProtectedIssue } from '../../../features/dashboard/protectedIssue';
import type { ApiRouteContext } from '../../../lib/api/client';
import {
  dataTemplateStatsApiV1DashboardStatsGetOptions,
  listDataTemplatesApiV1DashboardGetOptions,
} from '../../../lib/api/generated/@tanstack/react-query.gen';
import type { Client } from '../../../lib/api/generated/client';

/** @description 요약 화면의 최근 업무 최대 다섯 건 조회 */
function recentTaskOptions(client: Client) {
  return listDataTemplatesApiV1DashboardGetOptions({
    client,
    query: { size: 5, sort: 'reg_dt_desc' },
  });
}

/** @description 최근 업무와 요약 수치를 요청별 Query 캐시에 병렬 적재 */
async function loadDashboard({ context }: { context: ApiRouteContext }): Promise<void> {
  const { apiClient: client, queryClient } = context;
  try {
    await Promise.all([
      queryClient.ensureQueryData(dataTemplateStatsApiV1DashboardStatsGetOptions({ client })),
      queryClient.ensureQueryData(recentTaskOptions(client)),
    ]);
  } catch (error) {
    queryClient.setQueryData(dashboardIssueKey, safeProtectedIssue(error));
    return;
  }
  queryClient.removeQueries({ queryKey: dashboardIssueKey, exact: true });
}

export { loadDashboard, recentTaskOptions };
