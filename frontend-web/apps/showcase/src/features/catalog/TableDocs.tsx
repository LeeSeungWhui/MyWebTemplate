/**
 * 파일명: src/features/catalog/TableDocs.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 열 렌더러와 외부 제어로 채운 업무 표 및 빈 상태 비교
 */

import { type JSX, useState } from 'react';
import { CheckButton } from '../../components/CheckButton.tsx';
import { EasyTable, type TableColumn } from '../../components/EasyTable.tsx';
import { showcaseFixtureObj, type TeamSummaryRow } from '../../fixtures/overview.ts';

const TABLE_COLUMN_LIST: readonly TableColumn<TeamSummaryRow>[] = [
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

/**
 * @description 열 렌더러와 외부 제어로 채운 업무 표 및 빈 상태 비교
 * @returns 행 유무를 전환하는 카탈로그 예제 표
 * @throws 없음
 */
const TableDocs = (): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */
  const [isEmpty, setIsEmpty] = useState(false);

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <div className="min-w-0 space-y-3">
      <CheckButton label="빈 표 보기" checked={isEmpty} onChange={setIsEmpty} />
      <EasyTable
        caption="카탈로그 예제 표"
        columns={TABLE_COLUMN_LIST}
        rows={isEmpty ? [] : showcaseFixtureObj.teamSummaryList}
      />
    </div>
  );
};

export { TableDocs };
