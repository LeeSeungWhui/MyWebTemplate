/**
 * 파일명: src/features/tasks/taskQueries.ts
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 업무 쓰기 이후 목록·요약·상세 조회 동기화
 */

import type { ApiRouteContext } from '../../lib/api/client';
import {
  dataTemplateStatsApiV1DashboardStatsGetQueryKey,
  getDataTemplateDetailApiV1DashboardDataIdGetQueryKey,
  listDataTemplatesApiV1DashboardGetQueryKey,
} from '../../lib/api/generated/@tanstack/react-query.gen';

/** @description 모든 필터 목록과 통계, 변경된 ID의 상세 쿼리만 무효화 */
async function refreshTaskQueries(
  { apiClient, queryClient }: ApiRouteContext,
  dataId?: number,
): Promise<void> {
  const client = apiClient;
  await Promise.all([
    queryClient.invalidateQueries({
      queryKey: listDataTemplatesApiV1DashboardGetQueryKey({ client }),
    }),
    queryClient.invalidateQueries({
      queryKey: dataTemplateStatsApiV1DashboardStatsGetQueryKey({ client }),
      exact: true,
    }),
    dataId === undefined
      ? undefined
      : queryClient.invalidateQueries({
          queryKey: getDataTemplateDetailApiV1DashboardDataIdGetQueryKey({
            client,
            path: { dataId },
          }),
          exact: true,
        }),
  ]);
}

export { refreshTaskQueries };
