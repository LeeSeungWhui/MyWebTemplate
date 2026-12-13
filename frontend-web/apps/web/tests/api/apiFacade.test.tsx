// @vitest-environment happy-dom
/**
 * 파일명: tests/api/apiFacade.test.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-13
 * 설명: 세 가지 API 파사드와 중앙 오류·알림·요청 격리 계약 검증
 */

import type { UseQueryOptions } from '@tanstack/react-query';
import { QueryClient, QueryClientProvider, queryOptions } from '@tanstack/react-query';
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { PostOptions } from '../../src/lib/api';
import * as Api from '../../src/lib/api';
import type { ApiRouteContext, MutationRequestFactory } from '../../src/lib/api/client';
import { createApiClient, createForgotPasswordWebMutation, createLoginWebMutation } from '../../src/lib/api/client';
import { extractApiError } from '../../src/lib/api/extractApiError';
import {
  dataTemplateStatsApiV1DashboardStatsGetOptions,
  dataTemplateStatsApiV1DashboardStatsGetQueryKey,
  deleteDataTemplateApiV1DashboardDataIdDeletePostMutation,
  getSampleTaskDetailApiV1SampleTasksTaskIdGetOptions,
  listDataTemplatesApiV1DashboardGetOptions,
  listDataTemplatesApiV1DashboardGetQueryKey,
} from '../../src/lib/api/generated/@tanstack/react-query.gen';
import type { Client } from '../../src/lib/api/generated/client';
import { deleteSampleTaskApiV1SampleTasksTaskIdDeletePost } from '../../src/lib/api/generated/sdk.gen';
import { createIdentityChanges } from '../../src/lib/auth/session';
import { NotificationHost } from '../../src/lib/ui/NotificationHost';
import { createNotificationStore } from '../../src/lib/ui/notificationStore';
import { getRouter } from '../../src/router';
import { loadDashboard } from '../../src/routes/_protected/dashboard/-loader';

const routerState = vi.hoisted(() => ({ context: undefined as unknown }));

vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useRouter: () => ({ options: { context: routerState.context } }),
}));

/** 조회 페이로드 */
interface MembershipPayload {
  /** 집계 값 */
  count: number;
}

/** 조회 팩토리 계약 */
interface MembershipFactoryOptions {
  /** 요청별 클라이언트 */
  client: Client;
}

type MembershipFactory = (
  options: MembershipFactoryOptions,
) => UseQueryOptions<MembershipPayload, Error, MembershipPayload, (string | undefined)[]>;

/** 조회 하네스 계약 */
interface GetHarnessProps {
  /** 검증 대상 조회 팩토리 */
  queryFactory: MembershipFactory;
  /** 조회 활성 여부 */
  isEnabled: boolean;
}

let didSelect = false;

/** 조회 파사드 하네스 */
const GetHarness = ({ queryFactory, isEnabled }: GetHarnessProps) => {
  const membership = Api.useGet(queryFactory, undefined, {
    enabled: isEnabled,
    select: (queryData) => {
      didSelect = true;
      return queryData;
    },
  });
  return <output data-testid="get-state">{membership.data?.count ?? 'none'}</output>;
};

/** 뮤테이션 하네스 계약 */
interface PostHarnessProps {
  /** 뮤테이션 옵션 */
  postOptions: PostOptions;
  /** 호출자가 재정의하려는 클라이언트 */
  overrideClient?: Client;
}

/** 뮤테이션 파사드 하네스 */
const PostHarness = ({ postOptions, overrideClient }: PostHarnessProps) => {
  const mutation = Api.usePost(createForgotPasswordWebMutation, postOptions);
  return (
    <button
      type="button"
      onClick={() => {
        const callerRequest = { body: { email: 'draft@example.invalid' } };
        if (overrideClient) Object.assign(callerRequest, { client: overrideClient });
        void mutation.mutateAsync(callerRequest);
      }}
    >
      저장
    </button>
  );
};

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** @description 요청 문맥 구성 */
const createRouteContext = (): ApiRouteContext => ({
  apiClient: createApiClient(),
  identityChanges: createIdentityChanges(new QueryClient(), createNotificationStore()),
  queryClient: new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } }),
  notificationStore: createNotificationStore(),
});

/** @description 테스트 하네스 렌더링 */
const renderHarness = (element: ReactNode, context: ApiRouteContext): void => {
  routerState.context = context;
  act(() => root.render(<QueryClientProvider client={context.queryClient}>{element}</QueryClientProvider>));
};

/** @description 지연 약속 계약 */
interface DeferredPromise {
  /** 대기 약속 */
  promise: Promise<void>;
  /** 완료 처리 */
  resolve: () => void;
}

/** @description 수동 완료 약속 생성 */
const createDeferred = (): DeferredPromise => {
  let resolveValue: () => void = () => undefined;
  const promise = new Promise<void>((resolve) => {
    resolveValue = resolve;
  });
  return { promise, resolve: resolveValue };
};

/** @description 파사드 조회 팩토리 */
const membershipFactory: MembershipFactory = (options) =>
  queryOptions({
    queryKey: ['facade-membership', options.client.getConfig().baseUrl],
    queryFn: async () => ({ count: 1 }),
  });

test('loadData returns void and hydrates the request cache', async () => {
  const context = createRouteContext();
  const loadResult = await Api.loadData(context, membershipFactory);
  expect(loadResult).toBeUndefined();
  expect(context.queryClient.getQueryData(['facade-membership', context.apiClient.getConfig().baseUrl])).toEqual({
    count: 1,
  });
});

test('useGet injects the router client and applies enabled and select overrides', async () => {
  const context = createRouteContext();
  let capturedClient: Client | undefined;
  const captureFactory: MembershipFactory = (options) => {
    capturedClient = options.client;
    return queryOptions({
      queryKey: ['facade-get', undefined],
      queryFn: async () => ({ count: 4 }),
    });
  };
  renderHarness(<GetHarness queryFactory={captureFactory} isEnabled={false} />, context);
  expect(capturedClient).toBe(context.apiClient);
  expect(container.textContent).toBe('none');
  didSelect = false;
  renderHarness(<GetHarness queryFactory={captureFactory} isEnabled />, context);
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
  expect(container.textContent).toBe('4');
  expect(didSelect).toBe(true);
});

test('usePost injects the client after caller fields, invalidates once and emits one success toast', async () => {
  const context = createRouteContext();
  const otherClient = createApiClient();
  const otherFetch = vi.fn<typeof fetch>();
  otherClient.setConfig({ fetch: otherFetch });
  const transport = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ result: { accepted: true } }));
  context.apiClient.setConfig({ fetch: transport });
  const invalidate = vi.spyOn(context.queryClient, 'invalidateQueries');
  context.queryClient.setQueryData(['facade-invalidate'], { count: 1 });
  renderHarness(
    <PostHarness
      postOptions={{ invalidateKeys: [['facade-invalidate']], successMessage: '저장했습니다.', showLoading: false }}
      overrideClient={otherClient}
    />,
    context,
  );
  await act(async () => {
    container.querySelector('button')?.click();
    await Promise.resolve();
    await Promise.resolve();
  });
  expect(transport).toHaveBeenCalledOnce();
  expect(otherFetch).not.toHaveBeenCalled();
  const request = transport.mock.calls[0][0];
  if (!(request instanceof Request)) throw new Error('Expected a generated SDK request');
  expect(await request.json()).toEqual({ email: 'draft@example.invalid' });
  expect(invalidate).toHaveBeenCalledExactlyOnceWith({ queryKey: ['facade-invalidate'] });
  expect(context.queryClient.getQueryState(['facade-invalidate'])?.isInvalidated).toBe(true);
  const notificationList = context.notificationStore.getState().notificationList;
  expect(notificationList).toHaveLength(1);
  expect(notificationList[0]).toMatchObject({ message: '저장했습니다.', tone: 'success' });
});

test('concurrent showLoading mutations keep one global loading indicator until all settle', async () => {
  const context = createRouteContext();
  const deferredList: DeferredPromise[] = [];
  context.apiClient.setConfig({
    fetch: async () => {
      const deferred = createDeferred();
      deferredList.push(deferred);
      await deferred.promise;
      return Response.json({ result: { accepted: true } });
    },
  });
  renderHarness(
    <>
      <NotificationHost notificationStore={context.notificationStore} />
      <PostHarness postOptions={{ showLoading: true }} />
    </>,
    context,
  );
  await act(async () => {
    container.querySelector('button')?.click();
    container.querySelector('button')?.click();
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
  expect(container.textContent).toContain('처리 중입니다.');
  await act(async () => {
    deferredList[0].resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
  expect(container.textContent).toContain('처리 중입니다.');
  await act(async () => {
    deferredList[1].resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
  expect(container.textContent).not.toContain('처리 중입니다.');
});

test('extractApiError distinguishes canceled, transport and backend envelopes', () => {
  expect(extractApiError(new DOMException('aborted', 'AbortError'))).toMatchObject({ isCanceled: true });
  expect(
    extractApiError({ status: false, code: 'DASH_500', message: '서버 오류입니다.', httpStatus: 500 }),
  ).toMatchObject({
    code: 'DASH_500',
    message: '서버 오류입니다.',
    status: 500,
    isTransportError: false,
  });
  expect(extractApiError(new TypeError('fetch failed'))).toMatchObject({ isTransportError: true });
});

test('QueryCache and MutationCache emit one global alarm while silent business errors stay inline', async () => {
  const router = getRouter();
  const { notificationStore, queryClient } = router.options.context;
  await queryClient
    .fetchQuery({
      queryKey: ['facade-query-error'],
      queryFn: async () => {
        throw { status: false, code: 'DASH_500', message: '조회 오류입니다.' };
      },
    })
    .catch(() => undefined);
  expect(notificationStore.getState().notificationList).toEqual([
    expect.objectContaining({ message: '조회 오류입니다.', tone: 'error' }),
  ]);
  notificationStore.getState().clearNotifications();
  await queryClient
    .getMutationCache()
    .build(queryClient, {
      mutationFn: async () => {
        throw { status: false, code: 'AUTH_401', message: '자격 오류입니다.' };
      },
      meta: { silentError: true },
    })
    .execute(undefined)
    .catch(() => undefined);
  expect(notificationStore.getState().notificationList).toHaveLength(0);
  await queryClient
    .getMutationCache()
    .build(queryClient, {
      mutationFn: async () => {
        throw new TypeError('fetch failed');
      },
      meta: { silentError: true },
    })
    .execute(undefined)
    .catch(() => undefined);
  expect(notificationStore.getState().notificationList).toHaveLength(1);
  expect(notificationStore.getState().notificationList[0].message).toContain('서비스에 일시적으로');
});

test('two routers keep notification stores and landing membership isolated', async () => {
  const routerA = getRouter();
  const routerB = getRouter();
  expect(routerA.options.context.notificationStore).not.toBe(routerB.options.context.notificationStore);
  routerA.options.context.notificationStore.getState().notifyError('A 라우터');
  expect(routerB.options.context.notificationStore.getState().notificationList).toHaveLength(0);
  const membershipKey = ['landing-membership', routerA.options.context.apiClient.getConfig().baseUrl] as const;
  routerA.options.context.queryClient.setQueryData(membershipKey, true);
  const hydrationA = await routerA.options.dehydrate?.();
  const hydrationB = await routerB.options.dehydrate?.();
  expect(hydrationA?.landingMembership).toBe(true);
  expect(hydrationB?.landingMembership).toBeUndefined();
});

test('identity notifications clear sender and receiver, revalidate once and unsubscribe', () => {
  const channels: BroadcastChannel[] = [];
  class Channel {
    onmessage?: (event: { data: string }) => void;
    constructor() {
      channels.push(this as unknown as BroadcastChannel);
    }
    postMessage(data: string) {
      for (const other of channels) {
        if (other !== (this as unknown as BroadcastChannel)) other.onmessage?.(new MessageEvent('message', { data }));
      }
    }
    close() {
      channels.splice(channels.indexOf(this as unknown as BroadcastChannel), 1);
    }
  }
  vi.stubGlobal('BroadcastChannel', Channel);
  const sender = getRouter().options.context;
  const receiver = getRouter().options.context;
  const independent = getRouter().options.context;
  const refresh = vi.fn();
  const stopSender = sender.identityChanges.subscribe(() => undefined);
  const stopReceiver = receiver.identityChanges.subscribe(refresh);
  for (const tab of [sender, receiver, independent]) {
    tab.queryClient.setQueryData(['profile'], 1);
    tab.notificationStore.getState().notifyError('정리 대상');
  }
  channels[0].postMessage('unrelated');
  expect(refresh).not.toHaveBeenCalled();
  expect(receiver.queryClient.getQueryData(['profile'])).toBe(1);
  sender.identityChanges.notify();
  expect(refresh).toHaveBeenCalledOnce();
  for (const tab of [sender, receiver]) {
    expect(tab.queryClient.getQueryData(['profile'])).toBeUndefined();
    expect(tab.notificationStore.getState().notificationList).toHaveLength(0);
  }
  expect(independent.queryClient.getQueryData(['profile'])).toBe(1);
  expect(independent.notificationStore.getState().notificationList).toHaveLength(1);
  stopReceiver();
  sender.identityChanges.notify();
  expect(refresh).toHaveBeenCalledOnce();
  stopSender();
  expect(channels).toHaveLength(0);
});

test('parallel dashboard preload delegates the failure to its single route panel', async () => {
  const context = getRouter().options.context;
  const transport = vi.fn().mockRejectedValue(new TypeError('network'));
  context.apiClient.setConfig({ fetch: transport });
  await loadDashboard({ context });
  expect(transport).toHaveBeenCalledTimes(2);
  expect(context.notificationStore.getState().notificationList).toHaveLength(0);
});

/** @description 실제 조회와 삭제 요청의 전송 설정 검증 */
const ProjectionHarness = ({
  readParams,
  deleteParams,
}: {
  readParams: { query: { page: number } };
  deleteParams: { path: { dataId: number } };
}) => {
  const list = Api.useGet(listDataTemplatesApiV1DashboardGetOptions, readParams);
  const remove = Api.usePost(deleteDataTemplateApiV1DashboardDataIdDeletePostMutation, { showLoading: false });
  return (
    <button type="button" disabled={!list.data} onClick={() => void remove.mutateAsync(deleteParams)}>
      삭제
    </button>
  );
};

/** @description 로그인 호출의 동시 진행 상태 검증 */
const SensitiveHarness = ({ showLoading }: { showLoading: boolean }) => {
  const login = Api.usePost(createLoginWebMutation, { showLoading });
  return (
    <button
      type="button"
      onClick={() =>
        void login
          .mutateAsync({
            body: { username: 'fixture', password: 'private-fixture', rememberMe: false },
          })
          .catch(() => undefined)
      }
    >
      시작
    </button>
  );
};

/** @description 완료 순서를 독립적으로 제어하는 실패 응답 */
const deferredFailure = () => {
  let reject: (reason: Error) => void = () => undefined;
  const promise = new Promise<Response>((_resolve, rejectPromise) => {
    reject = rejectPromise;
  });
  return { promise, reject };
};

/** 미등록 작업의 호출 결과를 관찰하는 하네스 */
const UnknownWriteHarness = ({
  factory,
  observe,
}: {
  factory: MutationRequestFactory<number, unknown, { body: string }>;
  observe: (result: Promise<number>) => void;
}) => {
  const mutation = Api.usePost(factory);
  return (
    <button type="button" onClick={() => observe(mutation.mutateAsync({ body: 'draft' }))}>
      실행
    </button>
  );
};

test('unregistered detail paths and query inputs never enter a cache or reach the SDK', async () => {
  const context = createRouteContext();
  const transport = vi.fn<typeof fetch>();
  context.apiClient.setConfig({ fetch: transport });
  await expect(
    Api.loadData(context, getSampleTaskDetailApiV1SampleTasksTaskIdGetOptions, { path: { taskId: 7 } }),
  ).rejects.toThrow('Unregistered API operation');
  const customQuery = vi.fn((_options: { query: { page: number } }) =>
    queryOptions({
      queryKey: ['custom'],
      queryFn: async () => 1,
    }),
  );
  await expect(Api.loadData(context, customQuery, { query: { page: 2 } })).rejects.toThrow(
    'Unregistered API operation',
  );
  expect(customQuery).not.toHaveBeenCalled();
  expect(context.queryClient.getQueryCache().getAll()).toHaveLength(0);
  expect(transport).not.toHaveBeenCalled();
});

test('unregistered writes reject before mutation creation, cache or transport', async () => {
  const context = createRouteContext();
  const transport = vi.fn(async () => 1);
  const factory = vi.fn(() => ({ mutationFn: transport }));
  const observe = vi.fn<(result: Promise<number>) => void>();
  const mutationEvent = vi.fn();
  const unsubscribe = context.queryClient.getMutationCache().subscribe(mutationEvent);
  try {
    renderHarness(<UnknownWriteHarness factory={factory} observe={observe} />, context);
    act(() => container.querySelector('button')?.click());
    expect(observe).toHaveBeenCalledOnce();
    await expect(observe.mock.calls[0][0]).rejects.toThrow('Unregistered API operation');
    expect(factory).not.toHaveBeenCalled();
    expect(transport).not.toHaveBeenCalled();
    expect(mutationEvent).not.toHaveBeenCalled();
    expect(context.notificationStore.getState().notificationList).toHaveLength(0);
  } finally {
    unsubscribe();
  }
});

test('does not suppress unrelated factory errors', async () => {
  const context = getRouter().options.context;
  const failedQuery: MembershipFactory = (options) =>
    queryOptions({
      queryKey: ['unrelated', options.client.getConfig().baseUrl],
      queryFn: async (): Promise<MembershipPayload> => {
        throw new TypeError('offline');
      },
    });
  await expect(Api.loadData(context, failedQuery)).rejects.toThrow('offline');
  expect(context.notificationStore.getState().notificationList).toHaveLength(1);
});

test('the generated sample delete sends no body and needs no explicit media type', async () => {
  const client = createApiClient();
  const transport = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ result: { id: 42 } }));
  client.setConfig({ fetch: transport });
  await deleteSampleTaskApiV1SampleTasksTaskIdDeletePost({ client, path: { taskId: 42 } });
  const request = transport.mock.calls[0][0];
  if (!(request instanceof Request)) throw new Error('Expected generated Request');
  expect(request.method).toBe('POST');
  expect(request.url).toMatch(/sample\/tasks\/42\/delete$/);
  expect(request.body).toBeNull();
  expect(request.headers.has('content-type')).toBe(false);
});
test('indirect SDK options cannot change the generated key, transport or delete request', async () => {
  const context = getRouter().options.context;
  const transport = vi.fn().mockImplementation(async () => Response.json({ result: {} }));
  context.apiClient.setConfig({ fetch: transport });
  const override = vi.fn();
  const extras = {
    client: createApiClient(),
    fetch: override,
    baseUrl: 'https://other.invalid',
    method: 'PUT',
    queryKey: ['foreign'],
    queryFn: override,
    body: { title: 'unapproved' },
    headers: { Authorization: 'foreign', 'Idempotency-Key': 'not-for-delete' },
  };
  const readParams = { ...extras, path: { dataId: 777 }, query: { page: 2 } } as { query: { page: number } };
  const deleteParams = { ...extras, query: { page: 42 }, path: { dataId: 42 } } as { path: { dataId: number } };
  await Api.loadData(context, listDataTemplatesApiV1DashboardGetOptions, readParams);
  const key = listDataTemplatesApiV1DashboardGetQueryKey({ client: context.apiClient, query: readParams.query });
  expect(context.queryClient.getQueryData(key)).toEqual({ result: {} });
  renderHarness(<ProjectionHarness readParams={readParams} deleteParams={deleteParams} />, context);
  await act(async () => container.querySelector('button')?.click());
  expect(override).not.toHaveBeenCalled();
  expect(transport).toHaveBeenCalledTimes(2);
  const [get, post] = transport.mock.calls.map(([request]) => request as Request);
  expect(get.url).toBe('http://sdk.invalid/api/bff/api/v1/dashboard?page=2');
  expect(post.url).toBe('http://sdk.invalid/api/bff/api/v1/dashboard/42/delete');
  expect(post.method).toBe('POST');
  expect(post.body).toBeNull();
  expect(post.headers.has('authorization')).toBe(false);
  expect(post.headers.has('idempotency-key')).toBe(false);
  await Api.loadData(context, dataTemplateStatsApiV1DashboardStatsGetOptions, readParams as never);
  expect(
    context.queryClient.getQueryData(dataTemplateStatsApiV1DashboardStatsGetQueryKey({ client: context.apiClient })),
  ).toEqual({ result: {} });
  expect(transport.mock.calls[2][0].url).toBe('http://sdk.invalid/api/bff/api/v1/dashboard/stats');
});

test.each([true, false])('older completion never clears newer credentials or loading: %s', async (showLoading) => {
  const context = getRouter().options.context;
  const first = deferredFailure();
  const second = deferredFailure();
  context.apiClient.setConfig({
    fetch: vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise),
  });
  renderHarness(
    <>
      <SensitiveHarness showLoading={showLoading} />
      <NotificationHost notificationStore={context.notificationStore} />
    </>,
    context,
  );
  const loading = () => context.queryClient.isMutating({ predicate: (entry) => entry.meta?.showLoading === true });
  await act(async () => {
    container.querySelector('button')?.click();
    container.querySelector('button')?.click();
  });
  expect(loading()).toBe(showLoading ? 2 : 0);
  const cache = context.queryClient.getMutationCache();
  expect(JSON.stringify(cache.getAll().map((entry) => entry.state))).not.toContain('private-fixture');
  await act(async () => first.reject(new DOMException('stop', 'AbortError')));
  expect(cache.getAll()).toHaveLength(1);
  expect(loading()).toBe(showLoading ? 1 : 0);
  expect(context.notificationStore.getState().notificationList).toHaveLength(0);
  renderHarness(null, context);
  await act(async () => second.reject(new TypeError('offline')));
  expect(cache.getAll()).toHaveLength(0);
  expect(loading()).toBe(0);
  expect(context.notificationStore.getState().notificationList).toHaveLength(1);
});
