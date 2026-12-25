/**
 * 파일명: tests/dashboard/dashboardFlows.test.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 대시보드 병렬 사전 적재와 로더 오류 전파 회귀 검증
 */

import { QueryClient } from '@tanstack/react-query';
import { expect, test } from 'vitest';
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
});

test('throws only the displayable part of a failed response, because the router serializes loader errors', async () => {
  const failurePayload = {
    status: false,
    code: 'HTTP_500_INTERNAL',
    message: '서버 오류가 발생했습니다',
    requestId: REQUEST_ID,
    stack: 'private stack',
    token: 'private-token',
  };
  const fetchImpl = async (): Promise<Response> => {
    return Response.json(failurePayload, { status: 500 });
  };
  const failure: unknown = await loadDashboard({ context: createRouteContext(fetchImpl) }).catch(
    (error: unknown) => error,
  );
  expect(failure).toEqual({
    code: 'HTTP_500_INTERNAL',
    message: '서버 오류가 발생했습니다',
    httpStatus: 500,
    requestId: REQUEST_ID,
    isCanceled: false,
  });
});
