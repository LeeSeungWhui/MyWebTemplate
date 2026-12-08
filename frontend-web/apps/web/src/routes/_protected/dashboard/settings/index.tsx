/**
 * 파일명: src/routes/_protected/dashboard/settings/index.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 보호 설정 라우트 등록 및 알 수 없는 탭의 URL 복귀
 */

import { createFileRoute, redirect } from '@tanstack/react-router';
import { ProtectedError } from '../../../../features/dashboard/ProtectedError';
import { ProtectedPending } from '../../../../features/dashboard/ProtectedPending';
import { loadSettings, settingsSearchSchema } from './-loader';
import { SettingsView } from './-view';

/** @description 정규화된 탭과 클라이언트 안전 조회 문맥 전달 */
function SettingsPage() {
  const context = Route.useRouteContext();
  const { tab } = Route.useSearch();
  return <SettingsView context={context} tab={tab ?? 'profile'} />;
}

export const Route = createFileRoute('/_protected/dashboard/settings/')({
  validateSearch: settingsSearchSchema,
  loaderDeps: ({ search }) => search,
  /** @description 사용하지 않는 탭과 중복 탭 파라미터의 정규 URL 이동 */
  beforeLoad: ({ location, search }) => {
    const rawTabs = new URLSearchParams(location.searchStr).getAll('tab');
    if (rawTabs.length > 1 || (rawTabs.length === 1 && rawTabs[0] !== search.tab)) {
      throw redirect({ to: '/dashboard/settings', search: { tab: 'profile' }, replace: true });
    }
  },
  loader: loadSettings,
  pendingComponent: ProtectedPending,
  errorComponent: ProtectedError,
  component: SettingsPage,
});
