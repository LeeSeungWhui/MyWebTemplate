/**
 * 파일명: src/routes/_protected/dashboard/settings/index.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 보호 설정 라우트 등록 및 알 수 없는 탭의 URL 복귀
 */

import { createFileRoute, redirect } from '@tanstack/react-router';
import type { JSX } from 'react';
import { ProtectedError } from '../../../../features/dashboard/ProtectedError.tsx';
import { ProtectedPending } from '../../../../features/dashboard/ProtectedPending.tsx';
import { loadSettings, settingsSearchSchema } from './-loader.ts';
import { SettingsView } from './-view.tsx';

/**
 * @description 정규화된 탭과 클라이언트 안전 조회 문맥 전달
 * @returns 선택된 설정 패널 화면
 * @throws 없음
 */
const SettingsPage = (): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */
  const context = Route.useRouteContext();
  const { tab } = Route.useSearch();

  /* 3. UI·폼 ====================================================================================================================== */

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return <SettingsView context={context} tab={tab ?? 'profile'} />;
};

export const Route = createFileRoute('/_protected/dashboard/settings/')({
  validateSearch: settingsSearchSchema,
  loaderDeps: ({ search }) => search,
  /**
   * @description 사용하지 않는 탭과 중복 탭 파라미터의 정규 URL 이동
   * @param options - 요청한 주소와 정규화한 검색 값
   * @returns 없음
   * @throws 주소의 탭이 정규 값과 다르면 프로필 탭 이동
   */
  beforeLoad: ({ location, search }) => {
    const rawTabList = new URLSearchParams(location.searchStr).getAll('tab');
    if (rawTabList.length > 1 || (rawTabList.length === 1 && rawTabList[0] !== search.tab)) {
      throw redirect({ to: '/dashboard/settings', search: { tab: 'profile' }, replace: true });
    }
  },
  loader: loadSettings,
  pendingComponent: ProtectedPending,
  errorComponent: ProtectedError,
  component: SettingsPage,
});
