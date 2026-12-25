/**
 * 파일명: src/routes/sample/dashboard/-view.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 대시보드 Showcase 화면
 */

import { Stat } from '@myweb/ui/Stat';
import type { JSX } from 'react';
import { DemoPage } from '../../../components/DemoPage.tsx';
import { EasyChart } from '../../../components/EasyChart.tsx';
import { EasyTable, type TableColumn } from '../../../components/EasyTable.tsx';
import { showcaseFixtureObj, type TeamSummaryRow } from '../../../fixtures/overview.ts';

const SIGNED_NUMBER = new Intl.NumberFormat('ko-KR', { signDisplay: 'exceptZero' });
const TEAM_COLUMN_LIST: readonly TableColumn<TeamSummaryRow>[] = [
  { id: 'team', label: '팀', cell: (row) => row.team },
  { id: 'done', label: '완료', align: 'end', cell: (row) => row.completed },
  { id: 'working', label: '진행', align: 'end', cell: (row) => row.progress },
];

/**
 * @description 마지막 두 달의 업무 건수 차이를 표시
 * @param valueList - 기간 순서에 맞춘 업무 건수
 * @returns 전월 대비 문구, 비교할 값이 없으면 미지정
 * @throws 없음
 */
const formatMonthHint = (valueList: readonly number[]): string | undefined => {
  const latest = valueList.at(-1);
  const previous = valueList.at(-2);
  if (latest === undefined || previous === undefined) return undefined;
  return `전월 대비 ${SIGNED_NUMBER.format(latest - previous)}건`;
};

/**
 * @description 대시보드 정적 데모 및 상호작용 화면
 * @returns 월별 지표·차트·팀 요약 화면
 * @throws 없음
 */
const DashboardView = (): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */
  const completedTotal = showcaseFixtureObj.teamSummaryList.reduce((total, row) => total + row.completed, 0);
  const progressTotal = showcaseFixtureObj.teamSummaryList.reduce((total, row) => total + row.progress, 0);

  /* 3. UI·폼 ====================================================================================================================== */

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <DemoPage label="샘플 01 · 지표" title="업무 대시보드" description="월별 업무 지표와 현재 팀 현황을 살펴보세요.">
      <section aria-label="업무 지표" className="grid gap-3 tablet:grid-cols-3">
        <Stat
          label={showcaseFixtureObj.chartSeriesList[0].label}
          value={completedTotal}
          hint={formatMonthHint(showcaseFixtureObj.chartSeriesList[0].values)}
        />
        <Stat
          label={showcaseFixtureObj.chartSeriesList[1].label}
          value={progressTotal}
          hint={formatMonthHint(showcaseFixtureObj.chartSeriesList[1].values)}
        />
        <Stat label="참여 팀" value={showcaseFixtureObj.teamSummaryList.length} />
      </section>
      <div className="grid min-w-0 items-start gap-4 desktop:grid-cols-[minmax(0,1fr)_26.25rem]">
        <EasyChart
          title="월별 업무"
          labels={showcaseFixtureObj.monthList}
          series={showcaseFixtureObj.chartSeriesList}
        />
        <EasyTable columns={TEAM_COLUMN_LIST} rows={showcaseFixtureObj.teamSummaryList} caption="팀별 업무 요약" />
      </div>
    </DemoPage>
  );
};

export { DashboardView };
