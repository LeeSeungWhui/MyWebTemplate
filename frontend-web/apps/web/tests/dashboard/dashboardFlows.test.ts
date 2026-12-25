/**
 * 파일명: tests/dashboard/dashboardFlows.test.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 대시보드 병렬 사전 적재와 안전한 실패 투영 회귀 검증
 */

import { QueryClient } from '@tanstack/react-query';
import { expect, test } from 'vitest';
import type { ProtectedIssue } from '../../src/features/dashboard/projectProtectedIssue.ts';
import { dashboardIssueKeyList } from '../../src/features/dashboard/protectedIssueKey.ts';
import type { TaskStats } from '../../src/features/tasks/acceptStats.ts';
import type { TaskList } from '../../src/features/tasks/acceptTasks.ts';
import { GET_STATS, LIST_TASKS } from '../../src/features/tasks/taskOperations.ts';
import type { ApiRouteContext } from '../../src/lib/api/client.ts';
import { queryKey } from '../../src/lib/api/queryKey.ts';
import { createIdentityChanges } from '../../src/lib/auth/session.ts';
import { createNotificationStore } from '../../src/lib/ui/notificationStore.ts';
import { loadDashboard } from '../../src/routes/_protected/dashboard/-loader.ts';

const REQUEST_ID = '2e4a7d7e-0f0b-4a5e-9b7c-8d9e0f1a2b3c';
const statsPayload: TaskStats = {
  status: true,
  message: '',
  result: { totalCount: 3, totalTaskAmt: '1200', taskStSummaryList: [] },
};
const listPayload: TaskList = {
  status: true,
  message: '',
  result: {
    taskList: [],
    listMetaObj: { page: 1, size: 5, sort: 'insert_dt_desc', q: '', taskSt: '', totalCount: 0 },
  },
};

/** @description 지정한 fetch 구현으로 라우터 요청 문맥 구성 */
const createRouteContext = (fetchImpl: typeof fetch): ApiRouteContext => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  const notificationStore = createNotificationStore();
  return {
    apiClient: fetchImpl,
    identityChanges: createIdentityChanges(queryClient, notificationStore),
    queryClient,
    notificationStore,
  };
};

test('loads stats and the latest five tasks in parallel with one canonical key each', async () => {
  const startedPathList: string[] = [];
  let resolveBothStarted: () => void = () => undefined;
  const bothStarted = new Promise<void>((resolve) => {
    resolveBothStarted = resolve;
  });
  const fetchImpl = async (input: RequestInfo | URL): Promise<Response> => {
    const requestUrl = new URL(input instanceof Request ? input.url : String(input));
    startedPathList.push(requestUrl.pathname);
    if (startedPathList.length === 2) resolveBothStarted();
    await bothStarted;
    if (requestUrl.pathname.endsWith('/api/v1/task/stats')) return Response.json(statsPayload);
    expect(requestUrl.pathname.endsWith('/api/v1/task')).toBe(true);
    expect(requestUrl.searchParams.get('size')).toBe('5');
    expect(requestUrl.searchParams.get('sort')).toBe('insert_dt_desc');
    return Response.json(listPayload);
  };
  const context = createRouteContext(fetchImpl);
  await loadDashboard({ context });
  expect(startedPathList).toHaveLength(2);
  expect(context.queryClient.getQueryData(queryKey(GET_STATS))).toEqual(statsPayload);
  expect(
    context.queryClient.getQueryData(queryKey(LIST_TASKS, { query: { size: 5, sort: 'insert_dt_desc' } })),
  ).toEqual(listPayload);
  expect(context.queryClient.getQueryData(dashboardIssueKeyList)).toBeUndefined();
});

test('projects only a bounded code, UUID and safe Korean backend message on failure', async () => {
  const failurePayload = {
    status: false,
    code: 'BFF_503',
    message: '잠시 후 다시 시도해 주세요.',
    requestId: REQUEST_ID,
    stack: 'private stack',
    token: 'private-token',
  };
  const fetchImpl = async (): Promise<Response> => {
    return Response.json(failurePayload, { status: 503 });
  };
  const context = createRouteContext(fetchImpl);
  await loadDashboard({ context });
  const dashboardIssue = context.queryClient.getQueryData<ProtectedIssue>(dashboardIssueKeyList);
  expect(dashboardIssue).toEqual({
    code: 'BFF_503',
    requestId: REQUEST_ID,
    message: '잠시 후 다시 시도해 주세요.',
  });
  expect(JSON.stringify(dashboardIssue)).not.toContain('private');
});

test('drops a backend message with markup or control characters from the safe projection', async () => {
  const fetchImpl = async (): Promise<Response> => {
    return Response.json(
      {
        status: false,
        code: 'TASK_500',
        message: '<script>alert(1)</script>',
        requestId: 'not-a-uuid',
      },
      { status: 500 },
    );
  };
  const context = createRouteContext(fetchImpl);
  await loadDashboard({ context });
  expect(context.queryClient.getQueryData(dashboardIssueKeyList)).toEqual({
    code: undefined,
    requestId: undefined,
    message: undefined,
  });
});
