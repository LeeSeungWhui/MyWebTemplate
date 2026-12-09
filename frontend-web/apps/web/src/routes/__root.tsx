/**
 * 파일명: src/routes/__root.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: Core HTML 문서 셸과 전역 스타일 로딩 경계
 */

import { QueryClientProvider } from '@tanstack/react-query';
import { createRootRouteWithContext, HeadContent, Link, Scripts } from '@tanstack/react-router';
import { type ReactNode, useEffect, useState } from 'react';
import { Button } from '../components/Button';
import { SkipToContent } from '../components/SkipToContent';
import type { ApiRouteContext } from '../lib/api/client';
import { applyTheme, readInitialTheme, type Theme } from '../lib/theme';
import appStylesUrl from '../styles/app.css?url';

type RootDocumentProps = {
  children: ReactNode;
};

/** @description 문서 언어, 접근성 링크, 라우트 셸 및 Start 스크립트 배치 */
function RootDocument({ children }: RootDocumentProps) {
  const { queryClient, identityChanges } = Route.useRouteContext();
  const initialTheme = Route.useLoaderData();
  const [theme, setTheme] = useState(initialTheme);

  /** @description 키보드로 선택한 테마의 문서·쿠키·토글 상태 동기화 */
  function selectTheme(value: Theme): void {
    applyTheme(value);
    setTheme(value);
  }

  /** @description 다른 탭의 신원 변경으로 현재 보호 화면 재검증 */
  useEffect(() => identityChanges.subscribe(() => window.location.reload()), [identityChanges]);

  return (
    <html lang="ko" data-theme={theme}>
      <head>
        <HeadContent />
      </head>
      <body className="min-h-dvh bg-page font-sans text-content antialiased">
        <QueryClientProvider client={queryClient}>
          <SkipToContent />
          <header className="border-b border-line bg-surface">
            <div className="mx-auto flex max-w-[1468px] flex-wrap items-center justify-between gap-2 px-5 py-2 tablet:px-8">
              <Link to="/" className="py-2 font-semibold text-accent hover:underline">
                MyWebTemplate
              </Link>
              <fieldset
                aria-label="화면 테마"
                className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface-subtle p-1 whitespace-nowrap"
              >
                <Button
                  type="button"
                  tone="secondary"
                  size="sm"
                  aria-pressed={theme === 'light'}
                  onClick={() => selectTheme('light')}
                >
                  라이트
                </Button>
                <Button
                  type="button"
                  tone="secondary"
                  size="sm"
                  aria-pressed={theme === 'dark'}
                  onClick={() => selectTheme('dark')}
                >
                  다크
                </Button>
              </fieldset>
            </div>
          </header>
          {children}
        </QueryClientProvider>
        <Scripts />
      </body>
    </html>
  );
}

export const Route = createRootRouteWithContext<ApiRouteContext>()({
  loader: () => readInitialTheme(),
  /** @description Core 메타데이터와 스타일시트·문서 아이콘 선언 */
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'MyWebTemplate' },
    ],
    links: [
      { rel: 'stylesheet', href: appStylesUrl },
      { rel: 'icon', href: '/favicon.png', type: 'image/png' },
    ],
  }),
  shellComponent: RootDocument,
});
