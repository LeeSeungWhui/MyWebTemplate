/**
 * 파일명: src/features/tasks/taskQueries.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 업무 쓰기 이후 목록·요약·상세 조회 동기화
 */

import { GET_STATS, GET_TASK, LIST_TASKS } from '../../features/tasks/taskOperations.ts';
import type { ApiRouteContext } from '../../lib/api/client.ts';
import { queryKey } from '../../lib/api/queryKey.ts';

/**
 * @description 모든 필터 목록과 통계, 변경된 ID의 상세 쿼리만 무효화
 * @param context - 라우터 API·캐시 문맥
 * @param taskId - 변경된 업무 식별자
 * @returns 없음
 * @throws 없음
 */
const refreshTaskQueries = async (context: ApiRouteContext, taskId?: number): Promise<void> => {
  const { queryClient } = context;
  await queryClient.invalidateQueries({
    queryKey: queryKey(LIST_TASKS),
  });
  await queryClient.invalidateQueries({
    queryKey: queryKey(GET_STATS),
    exact: true,
  });
  if (taskId === undefined) return;
  await queryClient.invalidateQueries({
    queryKey: queryKey(GET_TASK, { path: { taskId } }),
    exact: true,
  });
};

export { refreshTaskQueries };
