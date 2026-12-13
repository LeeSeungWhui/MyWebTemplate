/**
 * 파일명: src/components/Empty.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 빈 목록의 원인과 다음 행동
 */

import type { JSX, ReactNode } from 'react';

/** 빈 상태 표시 계약 */
interface EmptyProps {
  /** 빈 상태 제목 */
  title: string;
  /** 빈 상태 설명 */
  description?: string;
  /** 복구 동작 */
  children?: ReactNode;
}

/**
 * @description 빈 상태 설명과 선택적인 복구 동작 표시
 * @param props - 제목·설명·복구 동작
 * @returns 가운데 정렬된 빈 상태 영역
 * @throws 없음
 */
const Empty = ({ title, description, children }: EmptyProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <div className="grid justify-items-center gap-2 rounded-lg border border-dashed border-line bg-surface-subtle/50 px-6 py-8 text-center wrap-break-word break-keep">
      <span aria-hidden="true" className="mb-1 size-8 rounded-full border-2 border-line" />
      <p className="text-base font-semibold">{title}</p>
      {description && <p className="text-sm text-muted">{description}</p>}
      {children}
    </div>
  );
};

export type { EmptyProps };
export { Empty };
