/**
 * 파일명: src/routes/__root.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: Core HTML 문서 셸과 전역 스타일·알림 로딩 경계
 */

import { ValidationHost } from '@myweb/ui/form/ValidationHost';
import { SkipToContent } from '@myweb/ui/SkipToContent';
import { ThemeToggle } from '@myweb/ui/ThemeToggle';
import { QueryClientProvider } from '@tanstack/react-query';
import { createRootRouteWithContext, HeadContent, Link, Scripts } from '@tanstack/react-router';
import { type JSX, type ReactNode, useEffect, useState } from 'react';
import type { ApiRouteContext } from '../lib/api/client.ts';
import { applyTheme, readInitialTheme, type ThemeValue } from '../lib/theme.ts';
import { NotificationHost } from '../lib/ui/NotificationHost.tsx';
import appStylesUrl from '../styles/app.css?url';

/** 문서 셸 계약 */
interface RootDocumentProps {
  /** 라우터 화면 트리 */
  children: ReactNode;
}

/**
 * @description 문서 언어, 접근성 링크, 라우트 셸 및 Start 스크립트 배치
 * @param props - 라우터 화면 트리
 * @returns Core 문서 셸
 * @throws 없음
 */
const RootDocument = ({ children }: RootDocumentProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */
  const routeContext = Route.useRouteContext();
  const initialTheme = Route.useLoaderData();

  /* 3. UI·폼 ====================================================================================================================== */
  const [theme, setTheme] = useState<ThemeValue['theme'] | undefined>(initialTheme);

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */
  /**
   * @description 선택한 테마의 문서·쿠키·토글 상태 동기화
   * @param nextTheme - 적용할 테마, 없으면 시스템 설정
   * @returns 없음
   * @throws 없음
   */
  const handleTheme = (nextTheme?: ThemeValue['theme']): void => {
    applyTheme(nextTheme);
    setTheme(nextTheme);
  };

  /* 6. useEffect ================================================================================================================== */
  /** @description 다른 탭의 신원 변경으로 현재 보호 화면 재검증 */
  useEffect(
    () => routeContext.identityChanges.subscribe(() => window.location.reload()),
    [routeContext.identityChanges],
  );

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <html lang="ko" data-theme={theme}>
      <head>
        <HeadContent />
      </head>
      <body className="min-h-dvh bg-page font-sans text-content antialiased">
        <QueryClientProvider client={routeContext.queryClient}>
          <NotificationHost notificationStore={routeContext.notificationStore} />
          <SkipToContent />
          <header className="flex min-h-header items-center border-b border-line bg-surface">
            <div className="mx-auto flex w-full max-w-shell items-center justify-between gap-2 px-3 py-2 tablet:gap-5 tablet:px-6 desktop:px-8">
              <Link
                to="/"
                className="flex min-w-0 items-center gap-2 rounded-sm py-2 text-[0.8125rem] font-bold hover:text-accent tablet:gap-3 tablet:text-lg"
              >
                <span aria-hidden="true" className="relative block size-6 shrink-0 -skew-x-12 tablet:size-7">
                  <span className="absolute inset-x-1 top-0 h-[46%] rounded-sm bg-accent" />
                  <span className="absolute inset-x-1 bottom-0 h-[46%] rounded-sm border-2 border-accent" />
                </span>
                <span className="min-w-0 wrap-anywhere">{import.meta.env.VITE_PROJECT_NAME}</span>
              </Link>
              <div className="shrink-0">
                <ThemeToggle value={theme} compact onSelect={handleTheme} />
              </div>
            </div>
          </header>
          <ValidationHost>{children}</ValidationHost>
        </QueryClientProvider>
        <Scripts />
      </body>
    </html>
  );
};

export const Route = createRootRouteWithContext<ApiRouteContext>()({
  loader: () => readInitialTheme(),
  /** @description Core 메타데이터와 스타일시트·문서 아이콘 선언 */
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: import.meta.env.VITE_PROJECT_NAME },
    ],
    links: [
      { rel: 'stylesheet', href: appStylesUrl },
      { rel: 'icon', href: '/favicon.png', type: 'image/png' },
    ],
  }),
  shellComponent: RootDocument,
});
