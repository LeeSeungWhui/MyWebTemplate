/**
 * 파일명: src/routes/_protected/dashboard/index.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 보호 대시보드 요약 라우트 등록
 */

import { createFileRoute } from '@tanstack/react-router';
import type { JSX } from 'react';
import { ProtectedError } from '../../../features/dashboard/ProtectedError.tsx';
import { ProtectedPending } from '../../../features/dashboard/ProtectedPending.tsx';
import type { ProtectedIssue } from '../../../features/dashboard/projectProtectedIssue.ts';
import { dashboardIssueKeyList } from '../../../features/dashboard/protectedIssueKey.ts';
import { loadDashboard } from './-loader.ts';
import { DashboardView } from './-view.tsx';

/**
 * @description 라우트의 요청별 데이터 접근 문맥을 요약 화면에 전달
 * @returns 안전한 실패 표시 또는 대시보드 본문
 * @throws 없음
 */
const DashboardPage = (): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */
  const { queryClient } = Route.useRouteContext();
  const dashboardIssue = queryClient.getQueryData<ProtectedIssue>(dashboardIssueKeyList);

  /* 3. UI·폼 ====================================================================================================================== */

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  if (dashboardIssue) return <ProtectedError error={dashboardIssue} />;
  return <DashboardView />;
};

export const Route = createFileRoute('/_protected/dashboard/')({
  loader: loadDashboard,
  pendingComponent: ProtectedPending,
  errorComponent: ProtectedError,
  component: DashboardPage,
});
