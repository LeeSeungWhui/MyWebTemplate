/**
 * 파일명: src/features/tasks/taskQueries.ts
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 업무 쓰기 이후 목록·요약·상세 조회 동기화
 */

import type { ApiRouteContext } from '../../lib/api/client';
import {
  dataTemplateStatsApiV1DashboardStatsGetQueryKey,
  getDataTemplateDetailApiV1DashboardDataIdGetQueryKey,
  listDataTemplatesApiV1DashboardGetQueryKey,
} from '../../lib/api/generated/@tanstack/react-query.gen';

/**
 * @description 모든 필터 목록과 통계, 변경된 ID의 상세 쿼리만 무효화
 * @param context - 라우터 API·캐시 문맥
 * @param dataId - 변경된 업무 식별자
 * @returns 없음
 * @throws 없음
 */
const refreshTaskQueries = async (context: ApiRouteContext, dataId?: number): Promise<void> => {
  const { apiClient, queryClient } = context;
  await queryClient.invalidateQueries({
    queryKey: listDataTemplatesApiV1DashboardGetQueryKey({ client: apiClient }),
  });
  await queryClient.invalidateQueries({
    queryKey: dataTemplateStatsApiV1DashboardStatsGetQueryKey({ client: apiClient }),
    exact: true,
  });
  if (dataId === undefined) return;
  await queryClient.invalidateQueries({
    queryKey: getDataTemplateDetailApiV1DashboardDataIdGetQueryKey({ client: apiClient, path: { dataId } }),
    exact: true,
  });
};

export { refreshTaskQueries };
