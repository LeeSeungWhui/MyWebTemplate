/**
 * 파일명: src/routes/_protected/dashboard/tasks/index.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 보호 업무 페이지의 검색·loader 및 UI props 연결
 */

import { createFileRoute } from '@tanstack/react-router';
import { ProtectedError } from '../../../../features/dashboard/ProtectedError';
import { ProtectedPending } from '../../../../features/dashboard/ProtectedPending';
import { loadTasks, taskSearchSchema } from './-loader';
import { TasksView } from './-view';

/** @description 적용된 URL 검색, 조회 문맥, 필터 이동 콜백 전달 */
function TasksPage() {
  const search = Route.useSearch();
  const context = Route.useRouteContext();
  const navigate = Route.useNavigate();
  return (
    <TasksView
      key={`${search.q ?? ''}:${search.status ?? ''}:${search.pageSize}`}
      context={context}
      search={search}
      onSearch={(nextSearch) => navigate({ search: nextSearch })}
    />
  );
}

export const Route = createFileRoute('/_protected/dashboard/tasks/')({
  validateSearch: taskSearchSchema,
  loaderDeps: ({ search }) => search,
  loader: loadTasks,
  pendingComponent: ProtectedPending,
  errorComponent: ProtectedError,
  component: TasksPage,
});
