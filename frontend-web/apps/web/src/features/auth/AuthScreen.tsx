/**
 * 파일명: src/features/auth/AuthScreen.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 공개 인증 화면의 공통 레이아웃
 */

import { surfaceClassName } from '@myweb/ui/Card';
import type { ReactNode } from 'react';

type AuthScreenProps = {
  title: string;
  description: string;
  links: ReactNode;
  children: ReactNode;
};

/** @description 인증 단계의 제목, 안내 및 조작을 읽기 쉬운 폭으로 구성 */
function AuthScreen({ title, description, links, children }: AuthScreenProps) {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="mx-auto grid w-full max-w-shell content-center justify-items-center px-5 py-10 tablet:min-h-[calc(100dvh-var(--spacing-header))] tablet:px-8"
    >
      <div className={`grid w-full max-w-[440px] gap-5 p-5 tablet:p-7 ${surfaceClassName}`}>
        <div className="grid gap-2 wrap-break-word break-keep">
          <h1 className="text-heading font-semibold">{title}</h1>
          <p className="text-muted">{description}</p>
        </div>
        {children}
        <div className="flex flex-wrap gap-x-4 gap-y-2 border-t border-line pt-3 text-sm font-medium text-accent [&_a]:py-1 [&_a]:underline [&_a]:decoration-accent/40 [&_a]:underline-offset-4">
          {links}
        </div>
      </div>
    </main>
  );
}

export { AuthScreen };
