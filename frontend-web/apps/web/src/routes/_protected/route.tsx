/**
 * 파일명: src/routes/_protected/route.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 인증된 Core 문서의 요청 시점 검증 및 내부 복귀 경계
 */

import { Alert } from '@myweb/ui/Alert';
import { Button } from '@myweb/ui/Button';
import { createFileRoute, Link, Outlet, redirect } from '@tanstack/react-router';
import { webSessionOptions } from '../../features/auth/sessionQuery';
import { ProtectedError } from '../../features/dashboard/ProtectedError';
import { logoutWeb } from '../../lib/api/client';
import { sanitizeInternalPath } from '../../lib/auth/session';
import { useEasyObjRef } from '../../lib/easy/useEasyObjRef';

/** @description 보호 화면 공용 탐색 및 로그아웃 셸 */
function ProtectedLayout() {
  const { apiClient, identityChanges } = Route.useRouteContext();
  const [ui, uiRef] = useEasyObjRef(() => ({ isLoggingOut: false, error: '' }));
  const uiObj = uiRef.current;

  /** @description 세션 폐기 확정 후 모든 탭의 캐시 폐기 및 로그인 이동 */
  async function logout(): Promise<void> {
    if (uiObj.isLoggingOut) return;
    uiObj.isLoggingOut = true;
    uiObj.error = '';
    if (await logoutWeb(apiClient)) {
      identityChanges.notify();
      window.location.replace('/login');
      return;
    }
    uiObj.error = '로그아웃을 완료하지 못했습니다. 다시 시도해 주세요.';
    uiObj.isLoggingOut = false;
  }

  return (
    <div className="mx-auto grid w-full max-w-shell gap-x-6 px-5 tablet:grid-cols-[192px_minmax(0,1fr)] tablet:px-8 desktop:grid-cols-[224px_minmax(0,1fr)] desktop:gap-x-8">
      <div className="space-y-4 border-line py-4 tablet:min-h-[calc(100dvh-var(--spacing-header))] tablet:border-r tablet:py-8 tablet:pr-4">
        <nav aria-label="작업 공간">
          <ul className="flex flex-wrap gap-1 text-sm font-medium tablet:grid">
            {NAV_ITEMS.map(({ to, label }) => (
              <li key={to}>
                <Link
                  to={to}
                  activeOptions={{ exact: true, includeSearch: false }}
                  className="relative block rounded-md px-3 py-2 text-muted before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-full hover:bg-surface hover:text-content aria-[current=page]:font-semibold aria-[current=page]:text-accent aria-[current=page]:before:bg-accent"
                >
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="border-t border-line pt-4">
          <Button
            type="button"
            tone="secondary"
            size="sm"
            disabled={ui.isLoggingOut}
            onClick={logout}
          >
            {ui.isLoggingOut ? '로그아웃 중…' : '로그아웃'}
          </Button>
        </div>
        {ui.error && <Alert tone="error">{ui.error}</Alert>}
      </div>
      <Outlet />
    </div>
  );
}

const NAV_ITEMS = [
  { to: '/dashboard', label: '대시보드' },
  { to: '/dashboard/tasks', label: '업무' },
  { to: '/dashboard/settings', label: '설정' },
] as const;

export const Route = createFileRoute('/_protected')({
  /** @description 업무 API와 분리된 요청 단위 세션 검사와 안전한 내부 복귀 */
  beforeLoad: async ({ context, location }) => {
    const session = await context.queryClient.fetchQuery({
      ...webSessionOptions(context.apiClient),
      staleTime: 0,
    });
    if (session === 'member') return;
    if (session === 'unavailable') throw new Error('Session unavailable');
    context.queryClient.clear();
    throw redirect({
      to: '/login',
      search: { returnTo: sanitizeInternalPath(location.href) },
      replace: true,
    });
  },
  component: ProtectedLayout,
  errorComponent: ({ error }: { error: unknown }) => <ProtectedError error={error} standalone />,
});
