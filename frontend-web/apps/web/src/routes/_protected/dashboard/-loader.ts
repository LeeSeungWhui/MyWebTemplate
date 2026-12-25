/**
 * 파일명: src/routes/_protected/dashboard/-loader.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 대시보드 요약과 최근 업무의 병렬 사전 적재 계약
 */

import { projectProtectedIssue } from '../../../features/dashboard/projectProtectedIssue.ts';
import { dashboardIssueKeyList } from '../../../features/dashboard/protectedIssueKey.ts';
import { GET_STATS, LIST_TASKS } from '../../../features/tasks/taskOperations.ts';
import type { ApiRouteContext } from '../../../lib/api/client.ts';
import { extractApiError } from '../../../lib/api/extractApiError.ts';
import * as Api from '../../../lib/api/index.ts';

/**
 * @description 요약 수치를 라우터 요청 캐시에 적재
 * @param context - 라우터 요청 문맥
 * @returns 없음
 * @throws 조회 실패 시 네트워크 또는 권한 예외 전파
 */
const loadStatsPreload = async (context: ApiRouteContext): Promise<void> => {
  await Api.loadData(context, GET_STATS);
};

/**
 * @description 등록일 내림차순 최근 업무 다섯 건을 라우터 요청 캐시에 적재
 * @param context - 라우터 요청 문맥
 * @returns 없음
 * @throws 조회 실패 시 네트워크 또는 권한 예외 전파
 */
const loadRecentPreload = async (context: ApiRouteContext): Promise<void> => {
  await Api.loadData(context, LIST_TASKS, {
    query: { size: 5, sort: 'insert_dt_desc' },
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
    if (extractApiError(error).isCanceled) return;
    context.queryClient.setQueryData(dashboardIssueKeyList, projectProtectedIssue(error));
    return;
  }
  context.queryClient.removeQueries({ queryKey: dashboardIssueKeyList, exact: true });
};

export { loadDashboard };
