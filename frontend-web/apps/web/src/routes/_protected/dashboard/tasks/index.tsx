/**
 * 파일명: src/routes/_protected/dashboard/tasks/index.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 보호 업무 페이지의 검색·loader 및 UI props 연결
 */

import { createFileRoute } from '@tanstack/react-router';
import type { JSX } from 'react';
import { ProtectedError } from '../../../../features/dashboard/ProtectedError.tsx';
import { ProtectedPending } from '../../../../features/dashboard/ProtectedPending.tsx';
import { loadTasks, taskSearchSchema } from './-loader.ts';
import { TasksView } from './-view.tsx';

/**
 * @description 적용된 URL 검색, 조회 문맥, 필터 이동 콜백 전달
 * @returns 업무 목록 화면
 * @throws 없음
 */
const TasksPage = (): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */
  const search = Route.useSearch();
  const context = Route.useRouteContext();
  const navigate = Route.useNavigate();

  /* 3. UI·폼 ====================================================================================================================== */

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return <TasksView context={context} search={search} onSearch={(nextSearch) => navigate({ search: nextSearch })} />;
};

export const Route = createFileRoute('/_protected/dashboard/tasks/')({
  validateSearch: taskSearchSchema,
  loaderDeps: ({ search }) => search,
  // 다시 조회하는 동안 앞의 목록과 초점을 유지한다. 기본값은 빈 화면을 먼저 그린다.
  loader: { handler: loadTasks, staleReloadMode: 'blocking' },
  pendingComponent: ProtectedPending,
  errorComponent: ProtectedError,
  component: TasksPage,
});
