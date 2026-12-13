/**
 * 파일명: src/routes/_protected/dashboard/-view.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 보호 대시보드의 업무 지표와 최근 목록
 */

import { Alert } from '@myweb/ui/Alert';
import { Badge } from '@myweb/ui/Badge';
import { Button } from '@myweb/ui/Button';
import { Empty } from '@myweb/ui/Empty';
import { Skeleton } from '@myweb/ui/Skeleton';
import { Stat } from '@myweb/ui/Stat';
import { surfaceClassName } from '@myweb/ui/surfaceClassName';
import { Link } from '@tanstack/react-router';
import type { JSX } from 'react';
import { taskAmountFormat } from '../../../features/tasks/taskAmountFormat';
import { taskStatusLabelMap } from '../../../features/tasks/taskStatusLabelMap';
import { taskStatusToneMap } from '../../../features/tasks/taskStatusToneMap';
import * as Api from '../../../lib/api';
import {
  dataTemplateStatsApiV1DashboardStatsGetOptions,
  listDataTemplatesApiV1DashboardGetOptions,
} from '../../../lib/api/generated/@tanstack/react-query.gen';

/**
 * @description 사용자 소유 업무의 지표와 최신 항목 표시
 * @returns 요약 수치와 최근 업무 목록을 포함한 대시보드 본문
 * @throws 없음
 */
const DashboardView = (): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */
  const statsQuery = Api.useGet(dataTemplateStatsApiV1DashboardStatsGetOptions);
  const recentQuery = Api.useGet(listDataTemplatesApiV1DashboardGetOptions, {
    query: { size: 5, sort: 'reg_dt_desc' },
  });
  const statsResult = statsQuery.data?.result;
  const recentResult = recentQuery.data?.result;
  const statusSummaryList = statsResult?.statusSummaryList ?? [];
  const recentTaskList = (recentResult?.dataTemplateList ?? []).toSorted((leftTask, rightTask) => {
    const dateOrder = (rightTask.createdAt ?? '').localeCompare(leftTask.createdAt ?? '');
    return dateOrder || rightTask.id - leftTask.id;
  });
  const isDashboardPending = statsQuery.isPending || recentQuery.isPending;
  const isDashboardFailed = statsQuery.isError || recentQuery.isError;

  /* 3. UI·폼 ====================================================================================================================== */

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */
  /**
   * @description 실패한 요약·최근 업무 조회를 함께 다시 요청
   * @returns 없음
   * @throws 없음
   */
  const handleRetry = (): void => {
    void statsQuery.refetch();
    void recentQuery.refetch();
  };

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <main id="main-content" tabIndex={-1} className="w-full min-w-0 max-w-content space-y-8 py-8 desktop:py-12">
      <div className="space-y-2">
        <p className="text-sm font-semibold text-accent">작업 공간</p>
        <h1 className="text-title font-semibold">대시보드</h1>
        <p className="text-muted wrap-break-word break-keep">업무 현황과 최근에 등록한 항목을 확인하세요.</p>
      </div>
      {isDashboardPending ? (
        <div className="grid gap-3">
          <p role="status" className="text-sm text-muted">
            업무 현황을 불러오는 중입니다.
          </p>
          <Skeleton />
        </div>
      ) : null}
      {isDashboardFailed ? (
        <div className="space-y-3">
          <Alert tone="error">업무 현황을 불러오지 못했습니다.</Alert>
          <Button type="button" tone="secondary" onClick={handleRetry}>
            다시 시도
          </Button>
        </div>
      ) : null}
      {statsResult ? (
        <section aria-label="업무 요약" className="grid grid-cols-2 gap-3 desktop:grid-cols-4">
          <Stat label="전체 업무" value={statsResult.totalCount} />
          <Stat label="완료" value={statusSummaryList.find(({ status }) => status === 'done')?.count ?? 0} />
          <Stat label="진행 중" value={statusSummaryList.find(({ status }) => status === 'running')?.count ?? 0} />
          <Stat label="합계 금액" value={taskAmountFormat.format(statsResult.totalAmount)} />
        </section>
      ) : null}
      {recentResult ? (
        <section aria-labelledby="recent-tasks" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="recent-tasks" className="text-heading font-semibold">
              최근 업무
            </h2>
            <Link to="/dashboard/tasks" className="py-2 font-medium text-accent underline">
              업무 전체 보기
            </Link>
          </div>
          {recentTaskList.length === 0 ? (
            <Empty title="등록된 업무가 없습니다." description="업무 목록에서 첫 업무를 등록해 보세요." />
          ) : (
            <ul className={`divide-y divide-line ${surfaceClassName}`}>
              {recentTaskList.map((recentTaskItem) => (
                <li key={recentTaskItem.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                  <span className="min-w-0 wrap-anywhere break-keep">{recentTaskItem.title}</span>
                  <Badge tone={taskStatusToneMap[recentTaskItem.status]}>
                    {taskStatusLabelMap[recentTaskItem.status]}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
    </main>
  );
};

export { DashboardView };
