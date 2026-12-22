/**
 * 파일명: src/routes/_protected/dashboard/tasks/-loader.ts
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 업무 검색 정규화 및 화면과 공유하는 업무 요청 조회 계약
 */

import { taskKeywordSchema } from '../../../../features/tasks/taskKeywordSchema';
import { LIST_TASKS } from '../../../../features/tasks/taskOperations';
import { taskStatusSchema } from '../../../../features/tasks/taskStatusSchema';
import { trimTaskSearch } from '../../../../features/tasks/trimTaskSearch';
import * as Api from '../../../../lib/api';
import type { ApiRouteContext } from '../../../../lib/api/client';
import { zod } from '../../../../lib/schema';

const taskSearchSchema = zod.object({
  q: zod
    .union([zod.string(), zod.number(), zod.boolean(), zod.null()])
    .transform((value) => String(value))
    .pipe(taskKeywordSchema)
    .transform((value) => value || undefined)
    .optional()
    .catch(undefined),
  statCd: taskStatusSchema.optional().catch(undefined),
  status: zod.unknown().optional(),
  sort: zod.unknown().optional(),
  page: zod.int().min(1).max(100_000).optional().catch(undefined),
  pageSize: zod.int().min(1).max(50).optional().catch(undefined),
});

/** 업무 검색 상태 계약 */
interface TaskSearch {
  /** 100자 이하 검색어 */
  q?: string;
  /** 업무 상태 필터 */
  statCd?: 'ready' | 'pending' | 'running' | 'done' | 'failed';
  /** 폐기된 링크를 감지할 때만 읽고 목록 조회에는 쓰지 않는 URL 값 */
  sort?: unknown;
  /** 1 이상 100000 이하 페이지 번호 */
  page?: number;
  /** 1 이상 50 이하 페이지 크기 */
  pageSize?: number;
}

/**
 * @description 이전 링크는 SSR에서 다른 URL로 고쳐 쓰지 않고 필터 재적용 전까지 조회만 중단
 * @param search - 라우터가 읽은 검색 조건
 * @returns 폐기된 필터나 정렬이 포함되어 있으면 참
 * @throws 없음
 */
const isRetiredTaskSearch = (search: TaskSearch): boolean => {
  if ('status' in search) return true;
  const { sort } = search;
  if (Array.isArray(sort))
    return sort.some((value) => typeof value === 'string' && /^title_(?:asc|desc)$/i.test(trimTaskSearch(value)));
  return typeof sort === 'string' && /^title_(?:asc|desc)$/i.test(trimTaskSearch(sort));
};

/**
 * @description 적용된 URL 검색 상태로 업무 목록을 요청 캐시에 적재
 * @param props - 라우터 요청 문맥과 적용된 검색 상태
 * @returns 없음
 * @throws 조회 실패 시 네트워크 또는 권한 예외 전파
 */
const loadTasks = async ({ context, deps }: { context: ApiRouteContext; deps: TaskSearch }): Promise<void> => {
  if (isRetiredTaskSearch(deps)) return;
  await Api.loadData(context, LIST_TASKS, {
    query: { q: deps.q, statCd: deps.statCd, page: deps.page, size: deps.pageSize },
  });
};

export type { TaskSearch };
export { isRetiredTaskSearch, loadTasks, taskSearchSchema };
