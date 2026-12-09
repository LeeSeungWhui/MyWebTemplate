/**
 * 파일명: src/features/catalog/TableDocs.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 열 렌더러와 외부 제어로 채운 업무 표 및 빈 상태 비교
 */

import { CheckButton } from '../../components/CheckButton';
import { EasyTable, type TableColumn } from '../../components/EasyTable';
import { teamSummary } from '../../fixtures/overview';
import { useEasyObjRef } from '../../lib/easy/useEasyObjRef';

const columns: TableColumn<(typeof teamSummary)[number]>[] = [
  {
    id: 'team',
    label: '팀',
    /** @description 팀 이름 셀 표시 */
    cell: (row) => row.team,
  },
  {
    id: 'done',
    label: '완료',
    align: 'end',
    /** @description 완료 업무 수 셀 표시 */
    cell: (row) => row.completed,
  },
];

/** @description 열 렌더러와 외부 제어로 채운 업무 표 및 빈 상태 비교 */
function TableDocs() {
  const [ui, uiRef] = useEasyObjRef(() => ({ empty: false }));
  const uiObj = uiRef.current;
  return (
    <div className="min-w-0 space-y-3">
      <CheckButton
        label="빈 표 보기"
        checked={ui.empty}
        onChange={(empty) => {
          uiObj.empty = empty;
        }}
      />
      <EasyTable caption="카탈로그 예제 표" columns={columns} rows={ui.empty ? [] : teamSummary} />
    </div>
  );
}

export { TableDocs };
