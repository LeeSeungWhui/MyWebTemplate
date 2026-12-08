/**
 * 파일명: src/features/auth/AuthScreen.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 공개 인증 화면의 공통 레이아웃
 */

import type { ReactNode } from 'react';

type AuthScreenProps = { title: string; description: string; children: ReactNode };

/** @description 인증 단계의 제목, 안내 및 조작을 읽기 쉬운 폭으로 구성 */
function AuthScreen({ title, description, children }: AuthScreenProps) {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="mx-auto w-full max-w-[480px] px-5 py-10 tablet:py-16"
    >
      <header className="mb-6 grid gap-3 wrap-break-word break-keep">
        <h1 className="text-title font-semibold">{title}</h1>
        <p className="text-muted">{description}</p>
      </header>
      <div className="grid gap-5 rounded-md border border-line bg-surface p-5 tablet:p-7">
        {children}
      </div>
    </main>
  );
}

export { AuthScreen };
