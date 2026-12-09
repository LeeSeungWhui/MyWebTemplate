/**
 * 파일명: src/fixtures/overview.ts
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 탐색 링크와 익명 데이터 고정값
 */

const sampleLinks = [
  {
    number: '01',
    to: '/sample/dashboard',
    title: '대시보드',
    description: 'KPI와 상호작용 차트, 팀 요약',
  },
  {
    number: '02',
    to: '/sample/crud',
    title: 'CRUD',
    description: '검색·필터·페이지 이동과 브라우저 데이터 편집',
  },
  { number: '03', to: '/sample/form', title: '폼', description: '입력 검증과 리치 편집 미리보기' },
  { number: '04', to: '/sample/admin', title: '관리자', description: '권한 변경과 상세 드로어' },
  {
    number: '05',
    to: '/sample/portfolio',
    title: '샘플 포트폴리오',
    description: '로컬 worker 기반 PDF 미리보기',
  },
] as const;
const referenceLinks = [
  { to: '/component', title: '컴포넌트 카탈로그', description: '확장 컨트롤과 오버레이 갤러리' },
  { to: '/portfolio', title: '포트폴리오 사례', description: '템플릿 적용 사례' },
] as const;
const showcaseLinks = [...sampleLinks, ...referenceLinks] as const;
const channelOptions = ['기획', '개발', '디자인', '운영'] as const;
const priorityOptions = [
  { value: 'normal', label: '일반' },
  { value: 'urgent', label: '긴급' },
] as const;
const editorSeed = '# 데모 메모\n- 기능을 눌러 서식을 확인해 보세요.';
const months = ['9월', '10월', '11월', '12월'] as const;
const chartSeries = [
  { label: '완료 업무', values: [24, 38, 29, 42] },
  { label: '진행 업무', values: [18, 22, 21, 16] },
] as const;
const teamSummary = [
  { id: 'planning', team: '기획', completed: 13, progress: 5 },
  { id: 'engineering', team: '개발', completed: 18, progress: 8 },
  { id: 'operations', team: '운영', completed: 11, progress: 3 },
];
const portfolioProjects = [
  {
    to: '/sample/dashboard',
    title: 'Weekly Pulse',
    subtitle: '업무 현황',
    description: '지표를 한눈에 확인하고 기간별 변화를 탐색합니다.',
  },
  {
    to: '/sample/crud',
    title: 'Team Desk',
    subtitle: '운영 워크벤치',
    description: '작업을 검색하고 편집하며 목록 단위로 관리합니다.',
  },
  {
    to: '/sample/admin',
    title: 'Access Review',
    subtitle: '권한 리뷰',
    description: '상세 보기를 이용해 구성원 역할을 검토합니다.',
  },
] as const;

export {
  channelOptions,
  chartSeries,
  editorSeed,
  months,
  portfolioProjects,
  priorityOptions,
  referenceLinks,
  sampleLinks,
  showcaseLinks,
  teamSummary,
};
