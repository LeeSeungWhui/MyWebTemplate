/**
 * 파일명: src/routes/_protected/route.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 인증된 Core 문서의 요청 시점 검증 및 내부 복귀 경계
 */

import { Button } from '@myweb/ui/Button';
import { Drawer } from '@myweb/ui/Drawer';
import { createFileRoute, Link, Outlet, redirect, useRouter } from '@tanstack/react-router';
import { type JSX, useEffect, useRef, useState } from 'react';
import { GET_SESSION, LOGOUT } from '../../features/auth/authOperations.ts';
import { ProtectedError } from '../../features/dashboard/ProtectedError.tsx';
import { describeApiError } from '../../lib/api/describeApiError.ts';
import { extractApiError } from '../../lib/api/extractApiError.ts';
import * as Api from '../../lib/api/index.ts';
import { queryKey } from '../../lib/api/queryKey.ts';
import { sanitizeInternalPath } from '../../lib/reservedRoutes.ts';
import { ErrorAlert } from '../../lib/ui/ErrorAlert.tsx';
import { loadMembership } from '../-loader.ts';

const NAV_ITEM_LIST = [
  { to: '/dashboard', label: '대시보드' },
  { to: '/dashboard/tasks', label: '업무' },
  { to: '/dashboard/settings', label: '설정' },
] as const;

const navigationIconClassMap = new Map<string, string>([
  ['/dashboard', 'before:rounded-none before:border-solid before:border-x-[0.375rem] before:border-y-[0.15rem]'],
  ['/dashboard/tasks', 'before:rounded-none before:border-x-0 before:border-y-[0.3125rem] before:border-double'],
  ['/dashboard/settings', 'before:rounded-full before:border-[0.375rem] before:border-double'],
]);

const SIDEBAR_MEDIA_QUERY = '(min-width: 48rem)';

/** 보호 경로 전체가 공유하는 탐색과 세션 제어 */
interface WorkspaceNavigationProps {
  /** 로그아웃 요청 처리 중 */
  isLoggingOut: boolean;
  /** 로그아웃 오류 문구 */
  logoutError: string;
  /** 메뉴 선택 */
  onNavigate: () => void;
  /** 로그아웃 요청 */
  onLogout: () => Promise<void>;
}

/**
 * @description 화면 크기에 따라 사이드바 또는 드로어 한 곳에만 표시하는 공통 메뉴
 * @param props - 세션 처리 상태와 탐색·로그아웃 요청
 * @returns 현재 위치가 표시된 작업 공간 탐색
 * @throws 없음
 */
const WorkspaceNavigation = ({
  isLoggingOut,
  logoutError,
  onNavigate,
  onLogout,
}: WorkspaceNavigationProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <div className="space-y-5">
      <nav aria-label="작업 공간">
        <ul className="grid gap-1.5 text-sm font-medium">
          {NAV_ITEM_LIST.map(({ to, label }) => (
            <li key={to}>
              <Link
                to={to}
                activeOptions={{ exact: true, includeSearch: false }}
                onClick={onNavigate}
                className={`flex min-h-11 items-center gap-3 rounded-md px-3 py-2 text-muted wrap-anywhere before:size-4 before:shrink-0 before:border-2 hover:bg-surface-subtle hover:text-content aria-[current=page]:bg-accent-soft aria-[current=page]:font-semibold aria-[current=page]:text-accent ${navigationIconClassMap.get(to) ?? 'before:-skew-x-12'}`}
              >
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <div className="border-t border-line pt-5">
        <Button type="button" tone="secondary" size="sm" disabled={isLoggingOut} onClick={onLogout}>
          {isLoggingOut ? '로그아웃 중…' : '로그아웃'}
        </Button>
      </div>
      <ErrorAlert message={logoutError} />
    </div>
  );
};

/**
 * @description 보호 화면 공용 탐색 및 로그아웃 셸
 * @returns 보호 화면 탐색과 본문 출구
 * @throws 없음
 */
const ProtectedLayout = (): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */
  const routeContext = Route.useRouteContext();
  const router = useRouter();
  // 드로어는 최상위 층에 떠서 중앙 알람을 가리므로 메뉴 안에 표시한다.
  const logoutMutation = Api.usePost(LOGOUT, { inlineError: true });

  /* 3. UI·폼 ====================================================================================================================== */
  const [logoutError, setLogoutError] = useState('');
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const sidebarRef = useRef<HTMLElement>(null);

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */
  /**
   * @description 세션 폐기 확정 후 모든 탭의 캐시 폐기 및 로그인 이동. 실패하면 닫힌 드로어를 다시 열어 안내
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
      setLogoutError(describeApiError(logoutFailure));
      if (!window.matchMedia(SIDEBAR_MEDIA_QUERY).matches) setIsMenuOpen(true);
    }
  };

  /**
   * @description 드로어를 닫고 이전 메뉴 실행 버튼으로 복귀
   * @returns 없음
   * @throws 없음
   */
  const handleCloseMenu = (): void => setIsMenuOpen(false);

  /* 6. useEffect ================================================================================================================== */
  /** @description 뒤로 가기와 넓은 화면 전환 시 열린 메뉴 및 포커스 정리 */
  useEffect(() => {
    if (!isMenuOpen) return;
    const tabletMedia = window.matchMedia(SIDEBAR_MEDIA_QUERY);

    /**
     * @description 모바일 실행 버튼이 숨겨지면 현재 데스크톱 메뉴로 포커스 복귀
     * @returns 없음
     * @throws 없음
     */
    const handleResize = (): void => {
      if (!tabletMedia.matches) return;
      setIsMenuOpen(false);
      requestAnimationFrame(() => sidebarRef.current?.querySelector<HTMLElement>('[aria-current="page"]')?.focus());
    };
    tabletMedia.addEventListener('change', handleResize);
    const unsubscribe = router.subscribe('onBeforeNavigate', () => setIsMenuOpen(false));
    return () => {
      unsubscribe();
      tabletMedia.removeEventListener('change', handleResize);
    };
  }, [isMenuOpen, router]);

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <div className="mx-auto grid w-full max-w-shell grid-cols-[minmax(0,1fr)] gap-x-6 px-4 tablet:grid-cols-[10rem_minmax(0,1fr)] tablet:px-6 desktop:grid-cols-[13rem_minmax(0,1fr)] desktop:gap-x-8 desktop:px-8">
      <aside
        ref={sidebarRef}
        className="hidden min-h-[calc(100dvh-var(--spacing-header))] border-r border-line py-6 pr-4 tablet:block desktop:py-8 desktop:pr-6"
      >
        {isMenuOpen ? null : (
          <WorkspaceNavigation
            isLoggingOut={logoutMutation.isPending}
            logoutError={logoutError}
            onNavigate={handleCloseMenu}
            onLogout={handleLogout}
          />
        )}
      </aside>
      <div className="pt-3 tablet:hidden">
        <Button
          type="button"
          aria-expanded={isMenuOpen}
          aria-haspopup="dialog"
          tone="secondary"
          size="sm"
          onClick={() => setIsMenuOpen(true)}
        >
          <span aria-hidden="true" className="grid h-3 w-4 items-center border-y-2 before:h-0.5 before:bg-current" />
          메뉴
        </Button>
      </div>
      {isMenuOpen ? (
        <Drawer open title="작업 공간" side="left" size="sm" onClose={handleCloseMenu}>
          <WorkspaceNavigation
            isLoggingOut={logoutMutation.isPending}
            logoutError={logoutError}
            onNavigate={handleCloseMenu}
            onLogout={handleLogout}
          />
        </Drawer>
      ) : null}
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
    await loadMembership({ context, requireFresh: true });
    const membershipValue = context.queryClient.getQueryData(queryKey(GET_SESSION));
    if (membershipValue === true) return;
    // 확인 실패의 원인은 랜딩과 같이 조용히 두고, SSR 문서에 실을 수 있는 통신 실패 안내만 던진다.
    if (membershipValue !== false) throw extractApiError(undefined);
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
