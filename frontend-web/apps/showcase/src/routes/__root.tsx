/**
 * 파일명: src/routes/__root.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: Showcase 문서, 테마 UI 및 공통 탐색
 */

import { ValidationHost } from '@myweb/ui/form/ValidationHost';
import { SkipToContent } from '@myweb/ui/SkipToContent';
import { ThemeToggle } from '@myweb/ui/ThemeToggle';
import { createRootRoute, HeadContent, Link, Scripts } from '@tanstack/react-router';
import { type JSX, type ReactNode, useState } from 'react';
import { applyTheme, readInitialTheme, type ThemeName } from '../lib/theme.ts';
import appStylesUrl from '../styles/app.css?url';

/** 문서 셸 계약 */
interface RootDocumentProps {
  /** 라우트 본문 */
  children: ReactNode;
}

const menuLinkClassName =
  'rounded-md px-2.5 py-1.5 text-muted transition-colors hover:bg-surface-subtle hover:text-accent aria-[current=page]:font-semibold aria-[current=page]:text-accent';

/**
 * @description SSR 테마 인계와 문서 공통 탐색
 * @param props - 라우트 본문
 * @returns Showcase 문서 셸
 * @throws 없음
 */
const RootDocument = ({ children }: RootDocumentProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */
  const [themeValue, setThemeValue] = useState<ThemeName['name'] | undefined>(Route.useLoaderData());

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */
  /**
   * @description 선택한 호스트 테마의 쿠키 및 UI 반영
   * @param nextTheme - 적용할 테마, 없으면 시스템 설정 복귀
   * @returns 없음
   * @throws 없음
   */
  const handleTheme = (nextTheme?: ThemeName['name']): void => {
    applyTheme(nextTheme);
    setThemeValue(nextTheme);
  };

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <html lang="ko" data-theme={themeValue}>
      <head>
        <HeadContent />
      </head>
      <body className="min-h-dvh bg-page font-sans text-content antialiased">
        <SkipToContent />
        <header className="flex min-h-header items-center border-b border-line bg-surface">
          <div className="mx-auto flex w-full max-w-shell flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-2 tablet:px-8 desktop:flex-nowrap">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <Link to="/" activeOptions={{ exact: true }} className="py-2 font-semibold text-accent hover:underline">
                {`${import.meta.env.VITE_PROJECT_NAME} Showcase`}
              </Link>
              <nav aria-label="주 메뉴" className="flex flex-wrap items-center gap-x-1 gap-y-2 text-sm">
                <Link to="/sample" className={menuLinkClassName}>
                  샘플
                </Link>
                <Link to="/portfolio" className={menuLinkClassName}>
                  포트폴리오
                </Link>
                <Link to="/component" className={menuLinkClassName}>
                  컴포넌트
                </Link>
              </nav>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
              <a
                href={import.meta.env.VITE_SHOWCASE_CORE_ORIGIN}
                referrerPolicy="no-referrer"
                className="rounded-md px-2.5 py-1.5 whitespace-nowrap text-muted transition-colors hover:bg-surface-subtle hover:text-accent"
              >
                Core로 돌아가기
              </a>
              <ThemeToggle value={themeValue} onSelect={handleTheme} />
            </div>
          </div>
        </header>
        <ValidationHost>{children}</ValidationHost>
        <Scripts />
      </body>
    </html>
  );
};

export const Route = createRootRoute({
  loader: (): ThemeName['name'] | undefined => readInitialTheme(),
  /** @description Showcase 외부 스타일시트와 문서 메타데이터 */
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: `${import.meta.env.VITE_PROJECT_NAME} Showcase` },
    ],
    links: [
      { rel: 'stylesheet', href: appStylesUrl },
      { rel: 'icon', href: '/favicon.png', type: 'image/png' },
    ],
  }),
  shellComponent: RootDocument,
});
