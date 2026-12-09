/**
 * 파일명: src/fixtures/workItems.ts
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: CRUD 업무와 관리자 구성원의 새로고침 기준
 */

const workStatusTone = { 대기: 'warning', 진행: 'info', 완료: 'success' } as const;
type WorkStatus = keyof typeof workStatusTone;
type WorkItem = { id: string; title: string; status: WorkStatus };
const workStatus = [
  { label: '대기', value: '대기' },
  { label: '진행', value: '진행' },
  { label: '완료', value: '완료' },
] as const;
const workItems: readonly WorkItem[] = [
  { id: 'brief', title: '프로젝트 브리프 정리', status: '완료' },
  { id: 'review', title: '디자인 검토', status: '진행' },
  { id: 'analytics', title: '지표 초안 작성', status: '대기' },
  { id: 'qa', title: '키보드 흐름 점검', status: '대기' },
  { id: 'release', title: '릴리스 안내 준비', status: '진행' },
  { id: 'copy', title: '도움말 문구 정리', status: '완료' },
];
type Member = { id: string; name: string; team: string; isAdmin: boolean };
const members: readonly Member[] = [
  { id: 'bada', name: '윤바다', team: '기획', isAdmin: true },
  { id: 'hanul', name: '정한울', team: '개발', isAdmin: false },
  { id: 'gaeul', name: '최가을', team: '운영', isAdmin: false },
];

export type { Member, WorkItem };
export { members, workItems, workStatus, workStatusTone };
