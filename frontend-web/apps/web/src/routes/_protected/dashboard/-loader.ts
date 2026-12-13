/**
 * 파일명: src/routes/_protected/dashboard/-loader.ts
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 대시보드 요약과 최근 업무의 병렬 사전 적재 계약
 */

import { projectProtectedIssue } from '../../../features/dashboard/projectProtectedIssue';
import { dashboardIssueKeyList } from '../../../features/dashboard/protectedIssueKey';
import * as Api from '../../../lib/api';
import type { ApiRouteContext } from '../../../lib/api/client';
import {
  dataTemplateStatsApiV1DashboardStatsGetOptions,
  listDataTemplatesApiV1DashboardGetOptions,
} from '../../../lib/api/generated/@tanstack/react-query.gen';

/**
 * @description 요약 수치를 라우터 요청 캐시에 적재
 * @param context - 라우터 요청 문맥
 * @returns 없음
 * @throws 조회 실패 시 네트워크 또는 권한 예외 전파
 */
const loadStatsPreload = async (context: ApiRouteContext): Promise<void> => {
  await Api.loadData(context, dataTemplateStatsApiV1DashboardStatsGetOptions);
};

/**
 * @description 등록일 내림차순 최근 업무 다섯 건을 라우터 요청 캐시에 적재
 * @param context - 라우터 요청 문맥
 * @returns 없음
 * @throws 조회 실패 시 네트워크 또는 권한 예외 전파
 */
const loadRecentPreload = async (context: ApiRouteContext): Promise<void> => {
  await Api.loadData(context, listDataTemplatesApiV1DashboardGetOptions, {
    query: { size: 5, sort: 'reg_dt_desc' },
  });
};

/**
 * @description 요약 수치와 최근 업무를 병렬로 적재하고 실패는 안전한 표시 값으로 보관
 * @param props - 라우터 요청 문맥
 * @returns 없음
 * @throws 없음
 */
const loadDashboard = async ({ context }: { context: ApiRouteContext }): Promise<void> => {
  try {
    await Promise.all([loadStatsPreload(context), loadRecentPreload(context)]);
  } catch (error) {
    context.queryClient.setQueryData(dashboardIssueKeyList, projectProtectedIssue(error));
    return;
  }
  context.queryClient.removeQueries({ queryKey: dashboardIssueKeyList, exact: true });
};

export { loadDashboard };
