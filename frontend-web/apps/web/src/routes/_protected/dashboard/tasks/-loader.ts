/**
 * 파일명: src/routes/_protected/dashboard/tasks/-loader.ts
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 업무 검색 정규화 및 화면과 공유하는 생성 SDK Query 계약
 */

import { taskStatusSchema } from '../../../../features/tasks/taskStatus';
import type { ApiRouteContext } from '../../../../lib/api/client';
import { listDataTemplatesApiV1DashboardGetOptions } from '../../../../lib/api/generated/@tanstack/react-query.gen';
import type { Client } from '../../../../lib/api/generated/client';
import { z } from '../../../../lib/schema';

const taskSearchSchema = z.object({
  q: z
    .union([z.string(), z.number(), z.boolean(), z.null()])
    .transform((value) => String(value).trim())
    .pipe(z.string().max(100))
    .transform((value) => value || undefined)
    .optional()
    .catch(undefined),
  status: taskStatusSchema.optional().catch(undefined),
  page: z.int().min(1).max(100_000).optional().catch(undefined),
  pageSize: z.int().min(1).max(50).optional().catch(undefined),
});

type TaskSearch = z.output<typeof taskSearchSchema>;

/** @description 적용된 URL 검색 상태를 생성 SDK 목록 조회 파라미터에 매핑 */
function taskListOptions(client: Client, search: TaskSearch) {
  const { q, status, page, pageSize } = search;
  return listDataTemplatesApiV1DashboardGetOptions({
    client,
    query: { q, status, page, size: pageSize },
  });
}

/** @description 업무 목록을 Query에 채우고 라우트 데이터는 반환하지 않음 */
async function loadTasks({
  context,
  deps,
}: {
  context: ApiRouteContext;
  deps: TaskSearch;
}): Promise<void> {
  await context.queryClient.ensureQueryData(taskListOptions(context.apiClient, deps));
}

export type { TaskSearch };
export { loadTasks, taskListOptions, taskSearchSchema };
