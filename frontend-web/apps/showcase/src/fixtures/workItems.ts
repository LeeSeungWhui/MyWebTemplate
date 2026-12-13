/**
 * 파일명: src/fixtures/workItems.ts
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: CRUD 업무와 관리자 구성원의 새로고침 기준 고정값
 */

/** 업무 상태 표시 색상 계약 */
interface WorkStatusToneMap {
  /** 대기 상태 색상 */
  대기: 'warning';
  /** 진행 상태 색상 */
  진행: 'info';
  /** 완료 상태 색상 */
  완료: 'success';
}

/** CRUD 업무 계약 */
interface WorkItem {
  /** 안정 업무 식별자 */
  id: string;
  /** 업무 제목 */
  title: string;
  /** 업무 상태 */
  status: '대기' | '진행' | '완료';
}

/** 관리자 구성원 계약 */
interface Member {
  /** 안정 구성원 식별자 */
  id: string;
  /** 구성원 이름 */
  name: string;
  /** 소속 팀 */
  team: string;
  /** 관리자 권한 여부 */
  isAdmin: boolean;
}

/** 업무 상태 선택지 계약 */
interface WorkStatusOption {
  /** 화면 표시 이름 */
  label: string;
  /** 업무 상태 값 */
  value: '대기' | '진행' | '완료';
}

/** 업무·구성원 픽스처 계약 */
interface WorkItemFixture {
  /** 업무 상태 색상 맵 */
  workStatusToneMap: WorkStatusToneMap;
  /** 업무 상태 선택지 목록 */
  workStatusList: readonly WorkStatusOption[];
  /** 초기 업무 목록 */
  workItemList: readonly WorkItem[];
  /** 초기 구성원 목록 */
  memberList: readonly Member[];
}

const workItemFixtureObj: WorkItemFixture = {
  workStatusToneMap: { 대기: 'warning', 진행: 'info', 완료: 'success' },
  workStatusList: [
    { label: '대기', value: '대기' },
    { label: '진행', value: '진행' },
    { label: '완료', value: '완료' },
  ],
  workItemList: [
    { id: 'brief', title: '프로젝트 브리프 정리', status: '완료' },
    { id: 'review', title: '디자인 검토', status: '진행' },
    { id: 'analytics', title: '지표 초안 작성', status: '대기' },
    { id: 'qa', title: '키보드 흐름 점검', status: '대기' },
    { id: 'release', title: '릴리스 안내 준비', status: '진행' },
    { id: 'copy', title: '도움말 문구 정리', status: '완료' },
  ],
  memberList: [
    { id: 'bada', name: '윤바다', team: '기획', isAdmin: true },
    { id: 'hanul', name: '정한울', team: '개발', isAdmin: false },
    { id: 'gaeul', name: '최가을', team: '운영', isAdmin: false },
  ],
};

export type { Member, WorkItem, WorkStatusOption };
export { workItemFixtureObj };
