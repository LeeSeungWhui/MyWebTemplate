/**
 * 파일명: src/components/EasyTable.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 열 정의와 고유 행 식별자를 사용하는 데이터 표
 */

import { surfaceClassName } from '@myweb/ui/surfaceClassName';
import type { JSX, ReactNode } from 'react';
import { useScrollTabStop } from '../lib/useScrollTabStop.ts';

/** 표 열 계약 */
interface TableColumn<Row, ColumnKey extends string = string> {
  /** 열 식별자 */
  id: ColumnKey;
  /** 열 머리글 */
  label: string;
  /** 숫자 열의 끝 정렬 여부 */
  align?: 'end';
  /** 행 셀 렌더러 */
  cell: (row: Row) => ReactNode;
}

/** 데이터 표 계약 */
interface EasyTableProps<Row, ColumnKey extends string = string> {
  /** 표 제목 */
  caption: string;
  /** 열 정의 목록 */
  columns: readonly TableColumn<Row, ColumnKey>[];
  /** 표시 행 목록 */
  rows: readonly Row[];
  /** 빈 상태 문구 */
  empty?: string;
}

/**
 * @description 제목·열 머리글과 빈 상태가 있는 수평 스크롤 표
 * @param props - 제목·열·행·빈 상태 문구
 * @returns 고유 행 식별자를 사용하는 데이터 표
 * @throws 없음
 */
const EasyTable = <Row extends { id: string }, ColumnKey extends string = string>({
  caption,
  columns,
  rows,
  empty = '표시할 항목이 없습니다.',
}: EasyTableProps<Row, ColumnKey>): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */

  /* 4. 커스텀 훅 ================================================================================================================== */
  const { attachPanel, tabIndex } = useScrollTabStop();

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <section
      aria-label={`${caption} 표`}
      tabIndex={tabIndex}
      ref={attachPanel}
      className={`min-w-0 overflow-x-auto ${surfaceClassName}`}
    >
      <table className="w-full min-w-[25rem] border-collapse text-left text-sm">
        <caption className="border-b border-line bg-surface px-4 py-3 text-left text-sm font-semibold text-content">
          {caption}
        </caption>
        <thead className="border-b border-line bg-surface-subtle text-xs font-semibold tracking-normal text-muted">
          <tr>
            {columns.map((column) => (
              <th key={column.id} scope="col" className={`px-4 py-2.5${column.align === 'end' ? ' text-end' : ''}`}>
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="border-t border-line/70 transition-colors hover:bg-surface-subtle/60">
              {columns.map((column) => (
                <td
                  key={column.id}
                  className={`px-4 py-3 text-sm wrap-anywhere tabular-nums${column.align === 'end' ? ' text-end' : ''}`}
                >
                  {column.cell(row)}
                </td>
              ))}
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <td colSpan={columns.length} className="px-4 py-8 text-center text-sm text-muted">
                {empty}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </section>
  );
};

export type { TableColumn };
export { EasyTable };
