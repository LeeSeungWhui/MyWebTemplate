/**
 * 파일명: src/routes/_protected/dashboard/-view.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 보호 대시보드의 업무 지표와 최근 목록
 */

import { Badge } from '@myweb/ui/Badge';
import { surfaceClassName } from '@myweb/ui/Card';
import { Empty } from '@myweb/ui/Empty';
import { Stat } from '@myweb/ui/Stat';
import { useSuspenseQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import {
  taskAmountFormat,
  taskStatusLabels,
  taskStatusTones,
} from '../../../features/tasks/taskStatus';
import { dataTemplateStatsApiV1DashboardStatsGetOptions } from '../../../lib/api/generated/@tanstack/react-query.gen';
import type { Client } from '../../../lib/api/generated/client';
import { recentTaskOptions } from './-loader';

/** @description 사용자 소유 업무의 지표 및 최신 항목 표시 */
function DashboardView({ client }: { client: Client }) {
  /* 2. 서버 데이터 ==== */
  const { data: stats } = useSuspenseQuery(
    dataTemplateStatsApiV1DashboardStatsGetOptions({ client }),
  );
  const { data: recent } = useSuspenseQuery(recentTaskOptions(client));

  /* 4. 커스텀 훅 ==== */
  const recentList = recent.result.dataTemplateList.toSorted((left, right) => {
    const dateOrder = (right.createdAt ?? '').localeCompare(left.createdAt ?? '');
    return dateOrder || right.id - left.id;
  });
  const { totalCount, totalAmount, statusSummaryList } = stats.result;

  /* 7. 렌더링 ==== */
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="w-full min-w-0 max-w-content space-y-8 py-8 desktop:py-12"
    >
      <div className="space-y-2">
        <p className="text-sm font-semibold text-accent">작업 공간</p>
        <h1 className="text-title font-semibold">대시보드</h1>
        <p className="text-muted wrap-break-word break-keep">
          업무 현황과 최근에 등록한 항목을 확인하세요.
        </p>
      </div>
      <section aria-label="업무 요약" className="grid grid-cols-2 gap-3 desktop:grid-cols-4">
        <Stat label="전체 업무" value={totalCount} />
        <Stat
          label="완료"
          value={statusSummaryList.find(({ status }) => status === 'done')?.count ?? 0}
        />
        <Stat
          label="진행 중"
          value={statusSummaryList.find(({ status }) => status === 'running')?.count ?? 0}
        />
        <Stat label="합계 금액" value={taskAmountFormat.format(totalAmount)} />
      </section>
      <section aria-labelledby="recent-tasks" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="recent-tasks" className="text-heading font-semibold">
            최근 업무
          </h2>
          <Link to="/dashboard/tasks" className="py-2 font-medium text-accent underline">
            업무 전체 보기
          </Link>
        </div>
        {recentList.length === 0 ? (
          <Empty
            title="등록된 업무가 없습니다."
            description="업무 목록에서 첫 업무를 등록해 보세요."
          />
        ) : (
          <ul className={`divide-y divide-line ${surfaceClassName}`}>
            {recentList.map((row) => (
              <li
                key={row.id}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
              >
                <span className="min-w-0 wrap-anywhere break-keep">{row.title}</span>
                <Badge tone={taskStatusTones[row.status]}>{taskStatusLabels[row.status]}</Badge>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}

export { DashboardView };
