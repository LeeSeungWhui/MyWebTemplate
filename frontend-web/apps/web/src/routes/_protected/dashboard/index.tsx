/**
 * 파일명: src/routes/_protected/dashboard/index.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 보호 대시보드 요약 라우트 등록
 */

import { createFileRoute } from '@tanstack/react-router';
import { ProtectedError } from '../../../features/dashboard/ProtectedError';
import { ProtectedPending } from '../../../features/dashboard/ProtectedPending';
import { dashboardIssueKey, type ProtectedIssue } from '../../../features/dashboard/protectedIssue';
import { loadDashboard } from './-loader';
import { DashboardView } from './-view';

/** @description 라우트의 요청별 데이터 접근 문맥을 요약 화면에 전달 */
function DashboardPage() {
  const { apiClient, queryClient } = Route.useRouteContext();
  const issue = queryClient.getQueryData<ProtectedIssue>(dashboardIssueKey);
  if (issue) return <ProtectedError error={issue} />;
  return <DashboardView client={apiClient} />;
}

export const Route = createFileRoute('/_protected/dashboard/')({
  loader: loadDashboard,
  pendingComponent: ProtectedPending,
  errorComponent: ProtectedError,
  component: DashboardPage,
});
