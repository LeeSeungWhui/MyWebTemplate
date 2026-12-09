/**
 * 파일명: src/routes/sample/admin/-view.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 관리자 데모 Showcase 화면
 */

import { Button } from '@myweb/ui/Button';
import { Drawer } from '@myweb/ui/Drawer';
import type { ReactNode } from 'react';
import { CheckButton } from '../../../components/CheckButton';
import { DemoPage } from '../../../components/DemoPage';
import { EasyTable, type TableColumn } from '../../../components/EasyTable';
import { type Member, members } from '../../../fixtures/workItems';
import { useEasyListRef } from '../../../lib/easy/useEasyListRef';
import { useEasyObjRef } from '../../../lib/easy/useEasyObjRef';

type MemberRow = {
  id: string;
  name: string;
  team: string;
  roleAction: ReactNode;
  detailAction: ReactNode;
};

/** @description 관리자 데모 정적 데모 및 상호작용 화면 */
function AdminView() {
  /* 1. 상수 ==== */
  const columns: TableColumn<MemberRow>[] = [
    { id: 'name', label: '이름', cell: (row) => row.name },
    { id: 'team', label: '팀', cell: (row) => row.team },
    { id: 'role', label: '관리 권한', cell: (row) => row.roleAction },
    { id: 'detail', label: '정보', cell: (row) => row.detailAction },
  ];

  /* 3. UI·폼 ==== */
  const [ui, uiRef] = useEasyObjRef(() => ({ detailId: '', detailOpen: false }));
  const uiObj = uiRef.current;
  const [member, memberRef] = useEasyListRef(() => members.map((member) => ({ ...member })));
  const memberList = memberRef.current;
  const detail = member.find((entry) => entry.id === ui.detailId);

  /* 5. 함수 ==== */
  /** @description 상세 및 권한 조작을 포함한 구성원 표 셀 구성 */
  function memberRow(row: Member): MemberRow {
    return {
      id: row.id,
      name: row.name,
      team: row.team,
      roleAction: (
        <CheckButton
          label={
            <>
              <span className="sr-only">{row.name} </span>
              관리자
            </>
          }
          checked={row.isAdmin}
          onChange={(value) => {
            const entry = memberList.find((entry) => entry.id === row.id);
            if (entry) entry.isAdmin = value;
          }}
        />
      ),
      detailAction: (
        <Button
          type="button"
          tone="secondary"
          aria-label={`${row.name} 상세`}
          onClick={() => {
            uiObj.detailId = row.id;
            uiObj.detailOpen = true;
          }}
        >
          상세
        </Button>
      ),
    };
  }

  /* 7. 렌더링 ==== */
  return (
    <DemoPage
      label="샘플 04 · 권한"
      title="관리자 데모"
      description="가상의 구성원 권한을 전환하고 상세 정보를 열어 보세요. 실제 권한은 변경되지 않습니다."
    >
      <EasyTable caption="구성원 권한" rows={member.map(memberRow)} columns={columns} />
      <Drawer
        open={ui.detailOpen && Boolean(detail)}
        title="구성원 상세"
        onClose={() => {
          uiObj.detailOpen = false;
        }}
      >
        {detail && (
          <dl className="grid grid-cols-2 gap-3">
            <dt>이름</dt>
            <dd>{detail.name}</dd>
            <dt>팀</dt>
            <dd>{detail.team}</dd>
            <dt>역할</dt>
            <dd>{detail.isAdmin ? '관리자' : '일반 구성원'}</dd>
          </dl>
        )}
      </Drawer>
    </DemoPage>
  );
}

export { AdminView };
