/**
 * 파일명: src/routes/_protected/route.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-13
 * 설명: 인증된 Core 문서의 요청 시점 검증 및 내부 복귀 경계
 */

import { Alert } from '@myweb/ui/Alert';
import { Button } from '@myweb/ui/Button';
import { createFileRoute, Link, Outlet, redirect } from '@tanstack/react-router';
import type { JSX } from 'react';
import { useState } from 'react';
import { landingMembershipOptions } from '../../features/auth/sessionQuery';
import { ProtectedError } from '../../features/dashboard/ProtectedError';
import * as Api from '../../lib/api';
import { createLogoutWebMutation } from '../../lib/api/client';
import { extractApiError } from '../../lib/api/extractApiError';
import { sanitizeInternalPath } from '../../lib/reservedRoutes';

const NAV_ITEM_LIST = [
  { to: '/dashboard', label: '대시보드' },
  { to: '/dashboard/tasks', label: '업무' },
  { to: '/dashboard/settings', label: '설정' },
] as const;

/**
 * @description 보호 화면 공용 탐색 및 로그아웃 셸
 * @returns 보호 화면 탐색과 본문 출구
 * @throws 없음
 */
const ProtectedLayout = (): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */
  const routeContext = Route.useRouteContext();
  const logoutMutation = Api.usePost(createLogoutWebMutation, { silentError: true });

  /* 3. UI·폼 ====================================================================================================================== */
  const [logoutError, setLogoutError] = useState('');

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */
  /**
   * @description 세션 폐기 확정 후 모든 탭의 캐시 폐기 및 로그인 이동
   * @returns 없음
   * @throws 없음
   */
  const handleLogout = async (): Promise<void> => {
    setLogoutError('');
    try {
      await logoutMutation.mutateAsync({});
      routeContext.identityChanges.notify();
      window.location.replace('/login');
    } catch (logoutFailure) {
      const logoutIssue = extractApiError(logoutFailure);
      if (!logoutIssue.isTransportError && !logoutIssue.isCanceled) setLogoutError(logoutIssue.message);
    }
  };

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <div className="mx-auto grid w-full max-w-shell gap-x-6 px-5 tablet:grid-cols-[12rem_minmax(0,1fr)] tablet:px-8 desktop:grid-cols-[14rem_minmax(0,1fr)] desktop:gap-x-8">
      <div className="space-y-4 border-line py-4 tablet:min-h-[calc(100dvh-var(--spacing-header))] tablet:border-r tablet:py-8 tablet:pr-4">
        <nav aria-label="작업 공간">
          <ul className="flex flex-wrap gap-1 text-sm font-medium tablet:grid">
            {NAV_ITEM_LIST.map(({ to, label }) => (
              <li key={to}>
                <Link
                  to={to}
                  activeOptions={{ exact: true, includeSearch: false }}
                  className="relative block rounded-md px-3 py-2 text-muted before:absolute before:inset-y-2 before:left-0 before:w-[0.1875rem] before:rounded-full hover:bg-surface hover:text-content aria-[current=page]:font-semibold aria-[current=page]:text-accent aria-[current=page]:before:bg-accent"
                >
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="border-t border-line pt-4">
          <Button type="button" tone="secondary" size="sm" disabled={logoutMutation.isPending} onClick={handleLogout}>
            {logoutMutation.isPending ? '로그아웃 중…' : '로그아웃'}
          </Button>
        </div>
        {logoutError && <Alert tone="error">{logoutError}</Alert>}
      </div>
      <Outlet />
    </div>
  );
};

/**
 * @description 보호 레이아웃 오류를 안전한 복구 화면으로 표시
 * @param props - 라우터 오류 값
 * @returns 보호 오류 복구 화면
 * @throws 없음
 */
const ProtectedErrorRoute = ({ error }: { error: unknown }): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return <ProtectedError error={error} standalone />;
};

export const Route = createFileRoute('/_protected')({
  /** @description 업무 API와 분리된 요청 단위 세션 검사와 안전한 내부 복귀 */
  beforeLoad: async ({ context, location }) => {
    const membershipValue = await context.queryClient.fetchQuery({
      ...landingMembershipOptions({ client: context.apiClient }),
      staleTime: 0,
    });
    if (membershipValue === true) return;
    if (membershipValue === null) throw new Error('Session unavailable');
    context.queryClient.clear();
    context.notificationStore.getState().clearNotifications();
    throw redirect({
      to: '/login',
      search: { returnTo: sanitizeInternalPath(location.href) },
      replace: true,
    });
  },
  component: ProtectedLayout,
  errorComponent: ProtectedErrorRoute,
});
