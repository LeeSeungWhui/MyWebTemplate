/**
 * 파일명: src/components/EasyTable.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 열 정의와 고유 행 식별자를 사용하는 데이터 표
 */

import type { ReactNode } from 'react';

type TableColumn<Row> = { id: string; label: string; cell: (row: Row) => ReactNode };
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
    <div className="overflow-x-auto rounded-md border border-line bg-surface">
      <table className="w-full min-w-[400px] border-collapse text-left text-sm">
        <caption className="px-4 py-3 text-left font-semibold">{caption}</caption>
        <thead className="bg-page">
          <tr>
            {columns.map((column) => (
              <th key={column.id} scope="col" className="px-4 py-2">
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="border-t border-line">
              {columns.map((column) => (
                <td key={column.id} className="px-4 py-2 wrap-anywhere">
                  {column.cell(row)}
                </td>
              ))}
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <td colSpan={columns.length} className="px-4 py-4 text-muted">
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
