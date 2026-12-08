/**
 * 파일명: src/routes/sample/dashboard/-view.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 대시보드 Showcase 화면
 */

import { DemoPage } from '../../../components/DemoPage';
import { EasyChart } from '../../../components/EasyChart';
import { EasyTable, type TableColumn } from '../../../components/EasyTable';
import { chartSeries, months, teamSummary } from '../../../fixtures/overview';

const statList = [
  { label: '완료 업무', value: '42' },
  { label: '진행 업무', value: '16' },
  { label: '참여 팀', value: '3' },
];
const columns: TableColumn<(typeof teamSummary)[number]>[] = [
  { id: 'team', label: '팀', cell: (row) => row.team },
  { id: 'done', label: '완료', cell: (row) => row.completed },
  { id: 'working', label: '진행', cell: (row) => row.progress },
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
      <dl className="grid gap-3 tablet:grid-cols-3">
        {statList.map((entry) => (
          <div key={entry.label} className="rounded-md border border-line bg-surface p-4">
            <dt className="text-sm text-muted">{entry.label}</dt>
            <dd className="text-title font-semibold text-accent">{entry.value}</dd>
          </div>
        ))}
      </dl>
      <EasyChart title="월별 업무" labels={months} series={chartSeries} />
      <EasyTable columns={columns} rows={teamSummary} caption="팀별 업무 요약" />
    </DemoPage>
  );
}

export { DashboardView };
