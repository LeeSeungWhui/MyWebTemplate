/**
 * 파일명: src/routes/__root.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: Showcase 문서, 테마 UI 및 공통 탐색
 */

import { createRootRoute, HeadContent, Link, Scripts } from '@tanstack/react-router';
import { type ReactNode, useState } from 'react';
import { Button } from '../components/Button';
import { SkipToContent } from '../components/SkipToContent';
import { applyTheme, readInitialTheme, type Theme } from '../lib/theme';
import appStylesUrl from '../styles/app.css?url';

/** @description SSR 테마 인계와 문서 공통 탐색 */
function RootDocument({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme | undefined>(Route.useLoaderData());

  /** @description 선택한 호스트 테마의 쿠키 및 UI 반영 */
  function selectTheme(value: Theme): void {
    applyTheme(value);
    setTheme(value);
  }

  return (
    <html lang="ko" data-theme={theme}>
      <head>
        <HeadContent />
      </head>
      <body className="min-h-dvh bg-page font-sans text-content antialiased">
        <SkipToContent />
        <header className="border-b border-line bg-surface">
          <div className="mx-auto flex max-w-[1468px] flex-wrap items-center justify-between gap-4 px-5 py-3 tablet:px-8">
            <nav aria-label="주 메뉴" className="flex flex-wrap items-center gap-4 text-sm">
              <Link to="/" className="font-semibold text-accent hover:underline">
                MyWebTemplate Showcase
              </Link>
              <Link
                to="/sample"
                className="rounded-md px-2.5 py-1.5 text-muted transition-colors hover:bg-surface-subtle hover:text-accent"
              >
                샘플
              </Link>
              <Link
                to="/portfolio"
                className="rounded-md px-2.5 py-1.5 text-muted transition-colors hover:bg-surface-subtle hover:text-accent"
              >
                포트폴리오
              </Link>
              <Link
                to="/component"
                className="rounded-md px-2.5 py-1.5 text-muted transition-colors hover:bg-surface-subtle hover:text-accent"
              >
                컴포넌트
              </Link>
              <a
                href={import.meta.env.VITE_SHOWCASE_CORE_ORIGIN}
                referrerPolicy="no-referrer"
                className="rounded-md px-2.5 py-1.5 text-muted transition-colors hover:bg-surface-subtle hover:text-accent"
              >
                Core로 돌아가기
              </a>
            </nav>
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
        <Scripts />
      </body>
    </html>
  );
}

export const Route = createRootRoute({
  loader: (): Theme | undefined => readInitialTheme(),
  /** @description Showcase 외부 스타일시트와 문서 메타데이터 */
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'MyWebTemplate Showcase' },
    ],
    links: [
      { rel: 'stylesheet', href: appStylesUrl },
      { rel: 'icon', href: '/favicon.png', type: 'image/png' },
    ],
  }),
  shellComponent: RootDocument,
});
