/**
 * 파일명: src/routes/_protected/dashboard/-view.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 보호 대시보드의 업무 지표와 최근 목록
 */

import { Alert } from '@myweb/ui/Alert';
import { Badge } from '@myweb/ui/Badge';
import { Button } from '@myweb/ui/Button';
import { Empty } from '@myweb/ui/Empty';
import { Icon } from '@myweb/ui/Icon';
import { Skeleton } from '@myweb/ui/Skeleton';
import { surfaceClassName } from '@myweb/ui/surfaceClassName';
import { Link } from '@tanstack/react-router';
import type { JSX } from 'react';
import * as Api from '../../../api/index.ts';
import { GET_STATS, LIST_TASKS } from '../../../features/tasks/taskOperations.ts';
import { taskStatusLabelMap } from '../../../features/tasks/taskStatusLabelMap.ts';
import { taskStatusToneMap } from '../../../features/tasks/taskStatusToneMap.ts';
import { formatDecimal } from '../../../lib/formatDecimal.ts';

/**
 * @description 사용자 소유 업무의 지표와 최신 항목 표시
 * @returns 요약 수치와 최근 업무 목록을 포함한 대시보드 본문
 * @throws 없음
 */
const DashboardView = (): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */
  const statsQuery = Api.useGet(GET_STATS);
  const recentQuery = Api.useGet(LIST_TASKS, {
    query: { size: 5, sort: 'insert_dt_desc' },
  });
  const statsResult = statsQuery.data?.result;
  const recentResult = recentQuery.data?.result;
  const taskStSummaryList = statsResult?.taskStSummaryList ?? [];
  const recentTaskList = recentResult?.taskList ?? [];
  const isDashboardPending = statsQuery.isPending || recentQuery.isPending;
  const isDashboardFailed = statsQuery.isError || recentQuery.isError;
  const isRefreshing = statsQuery.isFetching || recentQuery.isFetching;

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
    <main
      id="main-content"
      tabIndex={-1}
      className="w-full min-w-0 max-w-content space-y-5 py-4 tablet:space-y-6 tablet:py-6 desktop:py-8"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-heading font-bold desktop:text-[1.875rem] desktop:leading-10">대시보드</h1>
        {!isDashboardFailed && !isDashboardPending ? (
          <Button
            type="button"
            aria-busy={isRefreshing}
            tone="secondary"
            size="sm"
            disabled={isRefreshing}
            onClick={handleRetry}
          >
            {isRefreshing ? '새로고침 중…' : '새로고침'}
          </Button>
        ) : null}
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
          <Button type="button" tone="secondary" loading={isRefreshing} onClick={handleRetry}>
            다시 시도
          </Button>
        </div>
      ) : null}
      {statsResult ? (
        <dl
          aria-label="업무 요약"
          className={`grid grid-cols-2 gap-y-5 py-4 tabular-nums tablet:grid-cols-[1fr_1fr_1fr_1.45fr] tablet:py-5 [&>div]:min-w-0 [&>div]:px-4 desktop:[&>div]:px-6 [&>div:nth-child(even)]:border-l [&>div]:border-line tablet:[&>div+div]:border-l [&_dt]:text-sm [&_dt]:font-medium [&_dt]:text-muted [&_dd]:mt-1 [&_dd]:text-heading [&_dd]:font-semibold [&_dd]:wrap-anywhere desktop:[&_dd]:text-[1.875rem] ${surfaceClassName}`}
        >
          <div>
            <dt>전체 업무</dt>
            <dd>{statsResult.totalCount}</dd>
          </div>
          <div>
            <dt>진행 중</dt>
            <dd className="text-accent">
              {taskStSummaryList.find(({ taskSt }) => taskSt === 'running')?.taskCnt ?? 0}
            </dd>
          </div>
          <div>
            <dt>완료</dt>
            <dd>{taskStSummaryList.find(({ taskSt }) => taskSt === 'done')?.taskCnt ?? 0}</dd>
          </div>
          <div>
            <dt>합계 금액</dt>
            <dd>{formatDecimal(statsResult.totalTaskAmt)}</dd>
          </div>
        </dl>
      ) : null}
      {recentResult ? (
        <section aria-labelledby="recent-tasks" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="recent-tasks" className="text-lg font-semibold">
              최근 업무
            </h2>
            <Link
              to="/dashboard/tasks"
              className="group inline-flex items-center gap-2 py-2 text-sm font-semibold text-accent"
            >
              <span className="underline-offset-[0.25rem] group-hover:underline">
                {recentTaskList.length ? '업무 전체 보기' : '업무 목록으로 이동'}
              </span>
              <span className="grid h-4 w-2 place-items-center text-lg leading-none">
                <Icon name="next" />
              </span>
            </Link>
          </div>
          {recentTaskList.length === 0 ? (
            <Empty title="등록된 업무가 없습니다." description="업무 목록에서 첫 업무를 등록해 보세요." />
          ) : (
            <ul className={`divide-y divide-line ${surfaceClassName}`}>
              {recentTaskList.map((recentTaskItem) => (
                <li
                  key={recentTaskItem.taskId}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-4 py-3 tablet:grid-cols-[minmax(0,1fr)_6rem_minmax(7rem,25%)] tablet:gap-x-5 desktop:px-6"
                >
                  <span className="min-w-0 font-medium wrap-anywhere break-keep">{recentTaskItem.taskNm}</span>
                  <span>
                    <Badge tone={taskStatusToneMap[recentTaskItem.taskSt]}>
                      {taskStatusLabelMap[recentTaskItem.taskSt]}
                    </Badge>
                  </span>
                  <span className="col-span-2 min-w-0 text-sm text-muted tabular-nums wrap-anywhere tablet:col-span-1 tablet:text-right tablet:text-content">
                    <span className="sr-only">금액: </span>
                    {formatDecimal(recentTaskItem.taskAmt)}
                  </span>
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
