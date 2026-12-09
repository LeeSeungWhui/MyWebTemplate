/**
 * 파일명: src/components/Pagination.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 현재 위치가 읽히는 페이지 이동
 */

import { Button } from './Button';

type PaginationProps = {
  page: number;
  totalPages: number;
  label?: string;
  onPageChange: (page: number) => void;
};

/** @description 현재 페이지 공지 및 양 끝에서 이동 제어 비활성화 */
function Pagination({ page, totalPages, label = '페이지 이동', onPageChange }: PaginationProps) {
  return (
    <nav aria-label={label} className="flex flex-wrap items-center gap-2">
      <Button
        type="button"
        tone="secondary"
        size="sm"
        disabled={page <= 1}
        onClick={() => onPageChange(page - 1)}
      >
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
}

export { Pagination };
