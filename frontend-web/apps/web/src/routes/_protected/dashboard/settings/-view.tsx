/**
 * 파일명: src/routes/_protected/dashboard/settings/-view.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: URL과 연결된 프로필·알림·보안 설정 탐색
 */

import { surfaceClassName } from '@myweb/ui/surfaceClassName';
import { tabClassName } from '@myweb/ui/tabClassName';
import { Link } from '@tanstack/react-router';
import type { JSX } from 'react';
import { PasswordSettings } from '../../../../features/settings/PasswordSettings.tsx';
import { ProfileSettings } from '../../../../features/settings/ProfileSettings.tsx';
import { SessionSettings } from '../../../../features/settings/SessionSettings.tsx';
import type { ApiRouteContext } from '../../../../lib/api/client.ts';

/** 설정 탭 항목 */
interface SettingsTabItem {
  /** 정규화된 탭 값 */
  tab: 'profile' | 'notifications' | 'security';
  /** 탭 표시 문구 */
  label: string;
}

const settingsTabList: SettingsTabItem[] = [
  { tab: 'profile', label: '프로필' },
  { tab: 'notifications', label: '알림 설정' },
  { tab: 'security', label: '비밀번호 변경' },
];

/** 설정 화면 계약 */
interface SettingsViewProps {
  /** 라우터 요청 문맥 */
  context: ApiRouteContext;
  /** 현재 URL로 결정된 설정 탭 */
  tab: 'profile' | 'notifications' | 'security';
}

/**
 * @description 현재 URL로 결정되는 세 가지 보호 설정 화면
 * @param props - 라우터 문맥과 선택된 탭
 * @returns 탭 탐색과 선택 패널을 포함한 설정 화면
 * @throws 없음
 */
const SettingsView = ({ context, tab }: SettingsViewProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="w-full min-w-0 max-w-content space-y-5 py-4 tablet:space-y-6 tablet:py-6 desktop:py-8"
    >
      <h1 className="text-heading font-bold desktop:text-[1.875rem] desktop:leading-10">설정</h1>
      <nav aria-label="설정 탭" className="flex max-w-[38rem] flex-wrap gap-1 border-b border-line">
        {settingsTabList.map((settingsTabItem) => (
          <Link
            key={settingsTabItem.tab}
            to="/dashboard/settings"
            search={{ tab: settingsTabItem.tab }}
            activeOptions={{ exact: true }}
            aria-current={settingsTabItem.tab === tab ? 'page' : undefined}
            className={tabClassName}
          >
            {settingsTabItem.label}
          </Link>
        ))}
      </nav>
      <section aria-label="선택한 설정" className={`grid max-w-[38rem] gap-4 p-4 tablet:p-6 ${surfaceClassName}`}>
        {tab === 'security' ? (
          <>
            <PasswordSettings context={context} />
            <SessionSettings context={context} />
          </>
        ) : (
          <ProfileSettings key={tab} isNotifications={tab === 'notifications'} />
        )}
      </section>
    </main>
  );
};

export type { SettingsViewProps };
export { SettingsView };
