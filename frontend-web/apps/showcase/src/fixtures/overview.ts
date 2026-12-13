/**
 * 파일명: src/fixtures/overview.ts
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: Showcase 정적 탐색·폼·차트·포트폴리오 픽스처 고정값
 */

/** Showcase 내부 이동 경로 */
interface DemoLinkItem {
  /** 샘플 화면 번호 */
  number?: string;
  /** 이동할 Showcase 경로 */
  to:
    | '/sample'
    | '/sample/dashboard'
    | '/sample/crud'
    | '/sample/form'
    | '/sample/admin'
    | '/sample/portfolio'
    | '/component'
    | '/portfolio';
  /** 화면 이름 */
  title: string;
  /** 짧은 화면 설명 */
  description: string;
}

/** 라디오 선택지 계약 */
interface PriorityOption {
  /** 선택 값 */
  value: string;
  /** 화면 표시 이름 */
  label: string;
}

/** 차트 계열 계약 */
interface ChartSeriesItem {
  /** 계열 이름 */
  label: string;
  /** 기간 순서에 맞춘 값 목록 */
  values: readonly number[];
}

/** 팀별 업무 요약 계약 */
interface TeamSummaryRow {
  /** 안정 행 식별자 */
  id: string;
  /** 팀 이름 */
  team: string;
  /** 완료 업무 수 */
  completed: number;
  /** 진행 업무 수 */
  progress: number;
}

/** 포트폴리오 사례 계약 */
interface PortfolioProject {
  /** 이동할 Showcase 경로 */
  to: '/sample/dashboard' | '/sample/crud' | '/sample/admin';
  /** 사례 이름 */
  title: string;
  /** 사례 구분 */
  subtitle: string;
  /** 사례 설명 */
  description: string;
}

/** Showcase 정적 픽스처 계약 */
interface ShowcaseFixture {
  /** 샘플 화면 링크 목록 */
  sampleLinkList: readonly DemoLinkItem[];
  /** 참고 자료 링크 목록 */
  referenceLinkList: readonly DemoLinkItem[];
  /** 담당 팀 후보 */
  channelOptionList: readonly ['기획', '개발', '디자인', '운영'];
  /** 우선순위 후보 */
  priorityOptionList: readonly PriorityOption[];
  /** 편집기 초기 원문 */
  editorSeed: string;
  /** 차트 기간 목록 */
  monthList: readonly ['9월', '10월', '11월', '12월'];
  /** 차트 계열 목록 */
  chartSeriesList: readonly ChartSeriesItem[];
  /** 팀별 업무 요약 목록 */
  teamSummaryList: readonly TeamSummaryRow[];
  /** 포트폴리오 사례 목록 */
  portfolioProjectList: readonly PortfolioProject[];
}

const showcaseFixtureObj: ShowcaseFixture = {
  sampleLinkList: [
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
  ],
  referenceLinkList: [
    { to: '/component', title: '컴포넌트 카탈로그', description: '확장 컨트롤과 오버레이 갤러리' },
    { to: '/portfolio', title: '포트폴리오 사례', description: '템플릿 적용 사례' },
  ],
  channelOptionList: ['기획', '개발', '디자인', '운영'],
  priorityOptionList: [
    { value: 'normal', label: '일반' },
    { value: 'urgent', label: '긴급' },
  ],
  editorSeed: '# 데모 메모\n- 기능을 눌러 서식을 확인해 보세요.',
  monthList: ['9월', '10월', '11월', '12월'],
  chartSeriesList: [
    { label: '완료 업무', values: [24, 38, 29, 42] },
    { label: '진행 업무', values: [18, 22, 21, 16] },
  ],
  teamSummaryList: [
    { id: 'planning', team: '기획', completed: 13, progress: 5 },
    { id: 'engineering', team: '개발', completed: 18, progress: 8 },
    { id: 'operations', team: '운영', completed: 11, progress: 3 },
  ],
  portfolioProjectList: [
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
  ],
};

export type { ChartSeriesItem, DemoLinkItem, PortfolioProject, PriorityOption, TeamSummaryRow };
export { showcaseFixtureObj };
