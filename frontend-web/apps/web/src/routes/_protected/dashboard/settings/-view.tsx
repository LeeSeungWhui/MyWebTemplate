/**
 * 파일명: src/routes/_protected/dashboard/settings/-view.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: URL과 연결된 프로필·알림·보안 설정 탐색
 */

import { Link } from '@tanstack/react-router';
import { PasswordSettings } from '../../../../features/settings/PasswordSettings';
import { ProfileSettings } from '../../../../features/settings/ProfileSettings';
import type { ApiRouteContext } from '../../../../lib/api/client';
import type { SettingsTab } from './-loader';

/* 1. 상수 ==== */
const settingsTabs = [
  { tab: 'profile', label: '프로필' },
  { tab: 'notifications', label: '알림 설정' },
  { tab: 'security', label: '비밀번호 변경' },
] as const;

type SettingsViewProps = { context: ApiRouteContext; tab: SettingsTab };

/** @description 현재 URL로 결정되는 세 가지 보호 설정 화면 */
function SettingsView({ context, tab }: SettingsViewProps) {
  /* 7. 렌더링 ==== */
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="mx-auto w-full min-w-0 max-w-[1160px] space-y-6 px-5 py-8 tablet:px-8 desktop:py-12"
    >
      <header className="space-y-2">
        <p className="text-sm font-semibold text-accent">작업 공간</p>
        <h1 className="text-title font-semibold">설정</h1>
        <p className="text-muted wrap-break-word break-keep">
          계정 정보, 알림, 비밀번호를 관리하세요.
        </p>
      </header>
      <nav aria-label="설정 탭" className="flex flex-wrap gap-1 border-b border-line">
        {settingsTabs.map((entry) => (
          <Link
            key={entry.tab}
            to="/dashboard/settings"
            search={{ tab: entry.tab }}
            activeOptions={{ exact: true }}
            aria-current={entry.tab === tab ? 'page' : undefined}
            className="rounded-t-md border-b-2 border-transparent px-3 py-3 text-sm font-medium text-muted hover:text-content aria-[current=page]:border-accent aria-[current=page]:text-accent"
          >
            {entry.label}
          </Link>
        ))}
      </nav>
      <section
        aria-label="선택한 설정"
        className="max-w-[540px] rounded-md border border-line bg-surface p-4 tablet:p-6"
      >
        {tab === 'security' ? (
          <PasswordSettings context={context} />
        ) : (
          <ProfileSettings key={tab} context={context} isNotifications={tab === 'notifications'} />
        )}
      </section>
    </main>
  );
}

export { SettingsView };
