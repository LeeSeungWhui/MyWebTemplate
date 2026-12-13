/**
 * 파일명: src/components/DemoPage.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 가독성과 공통 화면 위치를 유지하는 데모 페이지 틀
 */

import type { JSX, ReactNode } from 'react';

/** 데모 페이지 틀 계약 */
interface DemoPageProps {
  /** 화면 구분 문구 */
  label: string;
  /** 화면 제목 */
  title: string;
  /** 화면 설명 */
  description: string;
  /** 실제 데모 본문 */
  children: ReactNode;
}

/**
 * @description 데모 소개와 본문 흐름의 공통 랜드마크
 * @param props - 구분·제목·설명·본문
 * @returns 공통 데모 페이지 래퍼
 * @throws 없음
 */
const DemoPage = ({ label, title, description, children }: DemoPageProps): JSX.Element => {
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
      className="mx-auto w-full max-w-shell space-y-8 px-5 py-8 tablet:px-8 tablet:py-12"
    >
      <div className="space-y-3 border-b border-line pb-6">
        <p className="text-sm font-semibold text-accent">{label}</p>
        <h1 className="text-title font-semibold wrap-break-word break-keep">{title}</h1>
        <p className="max-w-[41.25rem] wrap-break-word break-keep text-muted">{description}</p>
      </div>
      {children}
    </main>
  );
};

export { DemoPage };
