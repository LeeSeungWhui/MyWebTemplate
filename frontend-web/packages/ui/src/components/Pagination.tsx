/**
 * 파일명: src/components/Pagination.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 현재 위치가 읽히는 페이지 이동
 */

import type { JSX } from 'react';
import { Button } from './Button.tsx';

/** 페이지 이동 계약 */
interface PaginationProps {
  /** 현재 페이지 번호 */
  page: number;
  /** 마지막 페이지 번호 */
  totalPages: number;
  /** 이동 영역 접근 가능 이름 */
  label?: string;
  /** 페이지 변경 처리 */
  onPageChange: (page: number) => void;
}

/**
 * @description 현재 페이지 공지 및 양 끝에서 이동 제어 비활성화
 * @param props - 현재 페이지·전체 페이지·이름·변경 처리
 * @returns 이전·현재·다음으로 구성된 이동 영역
 * @throws 없음
 */
const Pagination = ({ page, totalPages, label = '페이지 이동', onPageChange }: PaginationProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <nav aria-label={label} className="flex flex-wrap items-center gap-2">
      <Button type="button" tone="secondary" size="sm" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
        이전
      </Button>
      <span
        role="status"
        aria-current="page"
        className="rounded-md bg-surface-subtle px-3 py-1.5 text-sm font-medium text-content tabular-nums"
      >
        {page} / {totalPages} 페이지
      </span>
      <Button
        type="button"
        tone="secondary"
        size="sm"
        disabled={page >= totalPages}
        onClick={() => onPageChange(page + 1)}
      >
        다음
      </Button>
    </nav>
  );
};

export type { PaginationProps };
export { Pagination };
