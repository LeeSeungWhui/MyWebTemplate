/**
 * 파일명: src/routes/sample/dashboard/-view.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 대시보드 Showcase 화면
 */

import { Stat } from '@myweb/ui/Stat';
import { DemoPage } from '../../../components/DemoPage';
import { EasyChart } from '../../../components/EasyChart';
import { EasyTable, type TableColumn } from '../../../components/EasyTable';
import { chartSeries, months, teamSummary } from '../../../fixtures/overview';

const totals = teamSummary.reduce(
  (total, row) => ({
    completed: total.completed + row.completed,
    progress: total.progress + row.progress,
  }),
  { completed: 0, progress: 0 },
);
const signedNumber = new Intl.NumberFormat('ko-KR', { signDisplay: 'exceptZero' });

/** @description 마지막 두 달의 업무 건수 차이를 표시 */
function monthHint(values: readonly number[]): string | undefined {
  const latest = values.at(-1);
  const previous = values.at(-2);
  if (latest === undefined || previous === undefined) return;
  return `전월 대비 ${signedNumber.format(latest - previous)}건`;
}

const columns: TableColumn<(typeof teamSummary)[number]>[] = [
  { id: 'team', label: '팀', cell: (row) => row.team },
  { id: 'done', label: '완료', align: 'end', cell: (row) => row.completed },
  { id: 'working', label: '진행', align: 'end', cell: (row) => row.progress },
];

/** @description 대시보드 정적 데모 및 상호작용 화면 */
function DashboardView() {
  /* 7. 렌더링 ==== */
  return (
    <DemoPage
      label="샘플 01 · 지표"
      title="업무 대시보드"
      description="월별 업무 지표와 현재 팀 현황을 살펴보세요."
    >
      <section aria-label="업무 지표" className="grid gap-3 tablet:grid-cols-3">
        <Stat
          label={chartSeries[0].label}
          value={totals.completed}
          hint={monthHint(chartSeries[0].values)}
        />
        <Stat
          label={chartSeries[1].label}
          value={totals.progress}
          hint={monthHint(chartSeries[1].values)}
        />
        <Stat label="참여 팀" value={teamSummary.length} />
      </section>
      <div className="grid min-w-0 items-start gap-4 desktop:grid-cols-[minmax(0,1fr)_420px]">
        <EasyChart title="월별 업무" labels={months} series={chartSeries} />
        <EasyTable columns={columns} rows={teamSummary} caption="팀별 업무 요약" />
      </div>
    </DemoPage>
  );
}

export { DashboardView };
