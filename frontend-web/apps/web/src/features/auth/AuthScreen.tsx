/**
 * 파일명: src/features/auth/AuthScreen.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 공개 인증 화면의 공통 레이아웃
 */

import { surfaceClassName } from '@myweb/ui/surfaceClassName';
import type { JSX, ReactNode } from 'react';

/** 인증 화면 계약 */
interface AuthScreenProps {
  /** 화면 제목 */
  title: string;
  /** 화면 안내 */
  description: string;
  /** 하단 이동 링크 */
  links: ReactNode;
  /** 인증 폼 본문 */
  children: ReactNode;
}

/**
 * @description 인증 단계의 제목, 안내 및 조작을 읽기 쉬운 폭으로 구성
 * @param props - 제목·안내·링크·본문
 * @returns 공통 인증 카드 화면
 * @throws 없음
 */
const AuthScreen = ({ title, description, links, children }: AuthScreenProps): JSX.Element => {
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
      className="mx-auto grid w-full max-w-shell content-center justify-items-center px-4 py-5 tablet:min-h-[calc(100dvh-var(--spacing-header))] tablet:px-8"
    >
      <div className={`grid w-full min-w-0 max-w-[27.5rem] gap-4 p-5 tablet:p-6 ${surfaceClassName}`}>
        <div className="grid gap-1.5 wrap-anywhere break-keep">
          <h1 className="text-heading font-bold">{title}</h1>
          <p className="text-sm leading-relaxed text-muted">{description}</p>
        </div>
        {children}
        <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 border-t border-line pt-3 text-sm font-medium text-accent [&_a]:py-2 [&_a]:underline [&_a]:decoration-accent/40 [&_a]:underline-offset-[0.25rem] hover:[&_a]:decoration-accent">
          {links}
        </div>
      </div>
    </main>
  );
};

export type { AuthScreenProps };
export { AuthScreen };
