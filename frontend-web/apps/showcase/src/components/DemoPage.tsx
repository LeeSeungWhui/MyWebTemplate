/**
 * 파일명: src/components/DemoPage.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 가독성과 공통 화면 위치를 유지하는 데모 페이지 틀
 */

import type { ReactNode } from 'react';

type DemoPageProps = { label: string; title: string; description: string; children: ReactNode };

/** @description 데모 소개와 본문 흐름의 공통 랜드마크 */
function DemoPage({ label, title, description, children }: DemoPageProps) {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="mx-auto w-full max-w-[1280px] space-y-8 px-5 py-8 tablet:px-8 tablet:py-12"
    >
      <header className="space-y-3 border-b border-line pb-6">
        <p className="text-sm font-semibold text-accent">{label}</p>
        <h1 className="text-title font-semibold wrap-break-word break-keep">{title}</h1>
        <p className="max-w-[660px] wrap-break-word break-keep text-muted">{description}</p>
      </header>
      {children}
    </main>
  );
}

export { DemoPage };
