/**
 * 파일명: src/components/Card.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 제목이 있는 정보 표면
 */

import { type JSX, type ReactNode, useId } from 'react';
import { surfaceClassName } from './surfaceClassName.ts';

/** 카드 표시 계약 */
interface CardProps {
  /** 카드 제목 */
  title: string;
  /** 카드 본문 */
  children: ReactNode;
  /** 제목 줄 오른쪽 동작 */
  action?: ReactNode;
}

/**
 * @description 콘텐츠를 제목으로 식별할 수 있는 독립 섹션
 * @param props - 카드 제목·본문·동작
 * @returns 제목으로 레이블된 섹션
 * @throws 없음
 */
const Card = ({ title, children, action }: CardProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */
  const titleId = useId();

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <section aria-labelledby={titleId} className={`min-w-0 p-5 ${surfaceClassName}`}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <h2 id={titleId} className="min-w-0 text-base font-semibold wrap-break-word break-keep">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
};

export type { CardProps };
export { Card };
