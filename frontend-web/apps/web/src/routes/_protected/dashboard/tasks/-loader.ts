/**
 * 파일명: src/routes/_protected/dashboard/tasks/-loader.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 업무 검색 정규화 및 화면과 공유하는 업무 요청 조회 계약
 */

import { taskKeywordSchema } from '../../../../features/tasks/taskKeywordSchema.ts';
import { LIST_TASKS } from '../../../../features/tasks/taskOperations.ts';
import { taskStatusSchema } from '../../../../features/tasks/taskStatusSchema.ts';
import type { ApiRouteContext } from '../../../../lib/api/client.ts';
import * as Api from '../../../../lib/api/index.ts';
import { zod } from '../../../../lib/schema.ts';

const taskSearchSchema = zod.object({
  q: zod
    .union([zod.string(), zod.number(), zod.boolean(), zod.null()])
    .transform((value) => String(value))
    .pipe(taskKeywordSchema)
    .transform((value) => value || undefined)
    .optional()
    .catch(undefined),
  taskSt: taskStatusSchema.optional().catch(undefined),
  page: zod.int().min(1).max(100_000).optional().catch(undefined),
  pageSize: zod.int().min(1).max(50).optional().catch(undefined),
});

/** 업무 검색 상태 계약 */
interface TaskSearch {
  /** 100자 이하 검색어 */
  q?: string;
  /** 업무 상태 필터 */
  taskSt?: 'ready' | 'pending' | 'running' | 'done' | 'failed';
  /** 1 이상 100000 이하 페이지 번호 */
  page?: number;
  /** 1 이상 50 이하 페이지 크기 */
  pageSize?: number;
}

/**
 * @description 적용된 URL 검색 상태로 업무 목록을 요청 캐시에 적재
 * @param props - 라우터 요청 문맥과 적용된 검색 상태
 * @returns 없음
 * @throws 조회 실패 시 네트워크 또는 권한 예외 전파
 */
const loadTasks = async ({ context, deps }: { context: ApiRouteContext; deps: TaskSearch }): Promise<void> => {
  await Api.loadData(context, LIST_TASKS, {
    query: { q: deps.q, taskSt: deps.taskSt, page: deps.page, size: deps.pageSize },
  });
};

export type { TaskSearch };
export { loadTasks, taskSearchSchema };
