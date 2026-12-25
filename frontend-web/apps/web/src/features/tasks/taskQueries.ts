/**
 * 파일명: src/features/tasks/taskQueries.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 업무 쓰기 이후 목록·요약·상세 캐시 동기화
 */

import type { ApiRouteContext } from '../../lib/api/client.ts';
import { queryKey } from '../../lib/api/queryKey.ts';
import type { Success } from '../../lib/api/readSuccess.ts';
import type { TaskList } from './acceptTasks.ts';
import type { Task } from './readTask.ts';
import { GET_STATS, GET_TASK, LIST_TASKS } from './taskOperations.ts';

/** 목록 화면이 이동할 페이지. 화면은 정렬을 고르지 않으므로 정렬 표기를 맞출 필요가 없음 */
interface TaskPage {
  /** 검색어 */
  q?: string;
  /** 진행 상태 */
  taskSt?: string;
  /** 페이지 번호 */
  page: number;
  /** 페이지 크기 */
  size?: number;
}

/** 업무 화면에 허용한 캐시 동작 */
interface TaskQueries {
  /** 모든 필터 목록과 통계, 지정한 업무의 상세만 무효화 */
  refresh: (context: ApiRouteContext, taskId?: number) => Promise<void>;
  /** 남아 있는 상세를 저장 응답으로 교체 */
  storeSaved: (context: ApiRouteContext, savedTask: Success<Task>) => Promise<void>;
  /** 삭제된 행을 모든 목록에서 먼저 제외하고 건수와 페이지는 서버에서 다시 확정 */
  removeTask: (context: ApiRouteContext, taskId: number) => void;
  /** 이동할 페이지 하나를 도착한 뒤 다시 조회하도록 표시 */
  expirePage: (context: ApiRouteContext, taskPage: TaskPage) => void;
}

const taskQueries = Object.freeze<TaskQueries>({
  refresh: async ({ queryClient }, taskId) => {
    await queryClient.invalidateQueries({ queryKey: queryKey(LIST_TASKS) });
    await queryClient.invalidateQueries({ queryKey: queryKey(GET_STATS), exact: true });
    if (taskId === undefined) return;
    await queryClient.invalidateQueries({ queryKey: queryKey(GET_TASK, { path: { taskId } }), exact: true });
  },
  storeSaved: async ({ queryClient }, savedTask) => {
    const detailKey = queryKey(GET_TASK, { path: { taskId: savedTask.result.taskId } });
    // 저장 전에 시작한 상세 조회가 늦게 도착해 저장값을 덮지 않도록 먼저 취소한다.
    await queryClient.cancelQueries({ queryKey: detailKey, exact: true });
    queryClient.setQueryData<Success<Task>>(detailKey, (cached) => cached && savedTask);
  },
  removeTask: (context, taskId) => {
    const { queryClient } = context;
    queryClient.setQueriesData<TaskList>({ queryKey: queryKey(LIST_TASKS) }, (previous) => {
      if (!previous?.result.taskList.some((task) => task.taskId === taskId)) return undefined;
      const taskList = previous.result.taskList.filter((task) => task.taskId !== taskId);
      return { ...previous, result: { ...previous.result, taskList } };
    });
    void taskQueries.refresh(context);
    queryClient.removeQueries({ queryKey: queryKey(GET_TASK, { path: { taskId } }), exact: true });
  },
  expirePage: ({ queryClient }, taskPage) => {
    void queryClient.invalidateQueries({
      queryKey: queryKey(LIST_TASKS, {
        query: { q: taskPage.q, taskSt: taskPage.taskSt, page: taskPage.page, size: taskPage.size },
      }),
      exact: true,
      refetchType: 'none',
    });
  },
});

export { taskQueries };
