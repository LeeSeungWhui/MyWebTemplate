/**
 * 파일명: src/components/EasyTable.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 열 정의와 고유 행 식별자를 사용하는 데이터 표
 */

import { surfaceClassName } from '@myweb/ui/Card';
import type { ReactNode } from 'react';

type TableColumn<Row> = {
  id: string;
  label: string;
  align?: 'end';
  cell: (row: Row) => ReactNode;
};
type EasyTableProps<Row> = {
  caption: string;
  columns: readonly TableColumn<Row>[];
  rows: readonly Row[];
  empty?: string;
};

/** @description 제목·열 머리글과 빈 상태가 있는 수평 스크롤 표 */
function EasyTable<Row extends { id: string }>({
  caption,
  columns,
  rows,
  empty = '표시할 항목이 없습니다.',
}: EasyTableProps<Row>) {
  return (
    <div className={`min-w-0 overflow-x-auto ${surfaceClassName}`}>
      <table className="w-full min-w-[400px] border-collapse text-left text-sm">
        <caption className="border-b border-line bg-surface px-4 py-3 text-left text-sm font-semibold text-content">
          {caption}
        </caption>
        <thead className="border-b border-line bg-surface-subtle text-xs font-semibold tracking-normal text-muted">
          <tr>
            {columns.map((column) => (
              <th
                key={column.id}
                scope="col"
                className={`px-4 py-2.5${column.align === 'end' ? ' text-end' : ''}`}
              >
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.id}
              className="border-t border-line/70 transition-colors hover:bg-surface-subtle/60"
            >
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
    </div>
  );
}

export type { TableColumn };
export { EasyTable };
