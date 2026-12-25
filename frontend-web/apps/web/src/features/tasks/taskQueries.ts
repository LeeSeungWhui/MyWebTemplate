/**
 * 파일명: src/features/tasks/taskQueries.ts
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 업무 목록 범위 판정과 쓰기 이후 목록·요약·상세 캐시 동기화
 */

import type { QueryKey } from '@tanstack/react-query';
import type { ApiRouteContext } from '../../lib/api/client.ts';
import { queryKey } from '../../lib/api/queryKey.ts';
import type { Success } from '../../lib/api/readSuccess.ts';
import type { TaskList } from './acceptTasks.ts';
import { getLastPage } from './getLastPage.ts';
import type { Task } from './readTask.ts';
import { GET_STATS, GET_TASK, LIST_TASKS } from './taskOperations.ts';

/** 목록 화면의 한 쪽. 화면은 정렬을 고르지 않으므로 정렬 표기를 맞출 필요가 없음 */
interface TaskPage {
  /** 검색어 */
  q?: string;
  /** 진행 상태 */
  taskSt?: string;
  /** 쪽 번호. 생략하면 첫 쪽 */
  page?: number;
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
  /** 캐시에 있는 쪽이 범위를 벗어났으면 이동할 마지막 쪽. 정상이거나 캐시에 없으면 없음 */
  findLastPage: (context: ApiRouteContext, taskPage: TaskPage) => number | undefined;
  /** 범위를 벗어났거나, 같은 조건을 나중에 받은 다른 쪽과 건수가 다른 쪽을 캐시에서 제외 */
  dropOutdatedPage: (context: ApiRouteContext, taskPage: TaskPage) => void;
}

/**
 * @description 목록 조회와 같은 정규화를 거친 쪽 하나의 캐시 키
 * @param taskPage - 필터와 쪽 위치
 * @returns 목록 캐시 키
 * @throws 없음
 */
const listKey = (taskPage: TaskPage): QueryKey =>
  queryKey(LIST_TASKS, {
    query: { q: taskPage.q, taskSt: taskPage.taskSt, page: taskPage.page, size: taskPage.size },
  });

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
  findLastPage: ({ queryClient }, taskPage) => {
    const cachedList = queryClient.getQueryData<TaskList>(listKey(taskPage));
    if (!cachedList) return undefined;
    const lastPage = getLastPage(cachedList.result.listMetaObj);
    return (taskPage.page ?? 1) > lastPage ? lastPage : undefined;
  },
  dropOutdatedPage: (context, taskPage) => {
    const { queryClient } = context;
    const cacheKey = listKey(taskPage);
    const cachedState = queryClient.getQueryState<TaskList>(cacheKey);
    if (!cachedState?.data) return;
    const { q: keyword, taskSt, totalCount } = cachedState.data.result.listMetaObj;
    const hasNewerCount = queryClient
      .getQueriesData<TaskList>({ queryKey: queryKey(LIST_TASKS) })
      .some(([otherKey, otherList]) => {
        const otherMetaObj = otherList?.result.listMetaObj;
        if (otherMetaObj?.q !== keyword || otherMetaObj.taskSt !== taskSt) return false;
        if (otherMetaObj.totalCount === totalCount) return false;
        return (queryClient.getQueryState(otherKey)?.dataUpdatedAt ?? 0) > cachedState.dataUpdatedAt;
      });
    if (hasNewerCount || taskQueries.findLastPage(context, taskPage))
      queryClient.removeQueries({ queryKey: cacheKey, exact: true });
  },
});

export type { TaskPage };
export { taskQueries };
