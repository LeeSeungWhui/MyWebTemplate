/**
 * 파일명: src/routes/sample/admin/-view.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 관리자 데모 Showcase 화면
 */

import { Button } from '@myweb/ui/Button';
import { Drawer } from '@myweb/ui/Drawer';
import type { JSX, ReactNode } from 'react';
import { useImmer } from 'use-immer';
import { CheckButton } from '../../../components/CheckButton.tsx';
import { DemoPage } from '../../../components/DemoPage.tsx';
import { EasyTable, type TableColumn } from '../../../components/EasyTable.tsx';
import { type Member, workItemFixtureObj } from '../../../fixtures/workItems.ts';

/** 구성원 표 행 계약 */
interface MemberRow {
  /** 안정 구성원 식별자 */
  id: string;
  /** 구성원 이름 */
  name: string;
  /** 소속 팀 */
  team: string;
  /** 관리자 권한 조작 */
  roleAction: ReactNode;
  /** 상세 보기 조작 */
  detailAction: ReactNode;
}

/** 관리자 상세 상태 계약 */
interface MemberDetailState {
  /** 상세 구성원 식별자 */
  detailId: string;
  /** 드로어 열림 여부 */
  isDetailOpen: boolean;
}

const MEMBER_COLUMN_LIST: readonly TableColumn<MemberRow>[] = [
  { id: 'name', label: '이름', cell: (row) => row.name },
  { id: 'team', label: '팀', cell: (row) => row.team },
  { id: 'role', label: '관리 권한', cell: (row) => row.roleAction },
  { id: 'detail', label: '정보', cell: (row) => row.detailAction },
];

/**
 * @description 관리자 데모 정적 데모 및 상호작용 화면
 * @returns 구성원 권한 표와 상세 드로어
 * @throws 없음
 */
const AdminView = (): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */
  const [memberList, updateMemberList] = useImmer<Member[]>(
    workItemFixtureObj.memberList.map((member) => ({ ...member })),
  );
  const [memberDetailState, updateMemberDetailState] = useImmer<MemberDetailState>({
    detailId: '',
    isDetailOpen: false,
  });
  const detailMember = memberList.find((member) => member.id === memberDetailState.detailId);

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */
  /**
   * @description 구성원의 관리자 권한 값을 안정 ID로 갱신
   * @param memberId - 대상 구성원 식별자
   * @param isAdmin - 다음 관리자 권한 값
   * @returns 없음
   * @throws 없음
   */
  const handleToggleRole = (memberId: string, isAdmin: boolean): void => {
    updateMemberList((draft) => {
      const member = draft.find((entry) => entry.id === memberId);
      if (member) member.isAdmin = isAdmin;
    });
  };

  /**
   * @description 구성원 상세 드로어 표시
   * @param memberId - 대상 구성원 식별자
   * @returns 없음
   * @throws 없음
   */
  const handleOpenDetail = (memberId: string): void => {
    updateMemberDetailState((draft) => {
      draft.detailId = memberId;
      draft.isDetailOpen = true;
    });
  };

  /**
   * @description 구성원 상세 드로어 닫기
   * @returns 없음
   * @throws 없음
   */
  const handleCloseDetail = (): void => {
    updateMemberDetailState((draft) => {
      draft.isDetailOpen = false;
    });
  };

  /**
   * @description 상세 및 권한 조작을 포함한 구성원 표 행 구성
   * @param member - 표시할 구성원
   * @returns 조작 열을 포함한 표 행
   * @throws 없음
   */
  const buildMemberRow = (member: Member): MemberRow => ({
    id: member.id,
    name: member.name,
    team: member.team,
    roleAction: (
      <CheckButton
        label={
          <>
            <span className="sr-only">{member.name} </span>
            관리자
          </>
        }
        checked={member.isAdmin}
        onChange={(isAdmin) => handleToggleRole(member.id, isAdmin)}
      />
    ),
    detailAction: (
      <Button
        type="button"
        tone="secondary"
        aria-label={`${member.name} 상세`}
        onClick={() => handleOpenDetail(member.id)}
      >
        상세
      </Button>
    ),
  });

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <DemoPage
      label="샘플 04 · 권한"
      title="관리자 데모"
      description="가상의 구성원 권한을 전환하고 상세 정보를 열어 보세요. 실제 권한은 변경되지 않습니다."
    >
      <EasyTable caption="구성원 권한" rows={memberList.map(buildMemberRow)} columns={MEMBER_COLUMN_LIST} />
      <Drawer
        open={memberDetailState.isDetailOpen && Boolean(detailMember)}
        title="구성원 상세"
        onClose={handleCloseDetail}
      >
        {detailMember && (
          <dl className="grid grid-cols-2 gap-3">
            <dt>이름</dt>
            <dd>{detailMember.name}</dd>
            <dt>팀</dt>
            <dd>{detailMember.team}</dd>
            <dt>역할</dt>
            <dd>{detailMember.isAdmin ? '관리자' : '일반 구성원'}</dd>
          </dl>
        )}
      </Drawer>
    </DemoPage>
  );
};

export { AdminView };
