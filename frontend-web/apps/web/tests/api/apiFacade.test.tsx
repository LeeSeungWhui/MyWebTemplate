// @vitest-environment happy-dom
/**
 * 파일명: tests/api/apiFacade.test.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 세 가지 API 파사드와 중앙 오류·알림·요청 격리 계약 검증
 */

import { QueryClientProvider } from '@tanstack/react-query';
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { buildTarget } from '../../src/api/buildTarget.ts';
import type { PostOptions } from '../../src/api/index.ts';
import * as Api from '../../src/api/index.ts';
import {
  CHANGE_PASSWORD,
  COMPLETE_RESET,
  GET_SESSION,
  LOGIN,
  LOGOUT,
  REQUEST_RESET,
  REVOKE_ALL,
  SIGNUP,
} from '../../src/features/auth/authOperations.ts';
import { GET_PROFILE, UPDATE_PROFILE } from '../../src/features/settings/profileOperations.ts';
import {
  CREATE_TASK,
  DELETE_TASK,
  GET_STATS,
  GET_TASK,
  LIST_TASKS,
  UPDATE_TASK,
} from '../../src/features/tasks/taskOperations.ts';
import { type ApiRouteContext, sendRequest } from '../../src/lib/api/client.ts';
import { type ApiErrorInfo, extractApiError } from '../../src/lib/api/extractApiError.ts';
import { queryKey } from '../../src/lib/api/queryKey.ts';

import { NotificationHost } from '../../src/lib/ui/NotificationHost.tsx';

import { getRouter } from '../../src/router.tsx';
import { loadDashboard } from '../../src/routes/_protected/dashboard/-loader.ts';

const routerState = vi.hoisted(() => ({ context: undefined as unknown }));

vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useRouter: () => ({ options: { context: routerState.context } }),
}));

interface GetHarnessProps {
  /** 조회 활성 여부 */
  isEnabled: boolean;
}

let didSelect = false;

/** 조회 파사드 하네스 */
const GetHarness = ({ isEnabled }: GetHarnessProps) => {
  const membership = Api.useGet(GET_STATS, undefined, {
    enabled: isEnabled,
    select: (queryData) => {
      didSelect = true;
      return queryData.result.totalCount;
    },
  });
  return <output data-testid="get-state">{membership.data ?? 'none'}</output>;
};

/** 뮤테이션 하네스 계약 */
interface PostHarnessProps {
  /** 뮤테이션 옵션 */
  postOptions: PostOptions;
  /** 호출자가 재정의하려는 클라이언트 */
  overrideClient?: typeof fetch;
}

/** 뮤테이션 파사드 하네스 */
const PostHarness = ({ postOptions, overrideClient }: PostHarnessProps) => {
  const mutation = Api.usePost(REQUEST_RESET, postOptions);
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
const createRouteContext = (): ApiRouteContext => getRouter().options.context;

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

const stats = {
  status: true,
  message: '통계',
  result: { totalCount: 4, totalTaskAmt: '0', taskStSummaryList: [{ taskSt: 'ready', taskCnt: 4, taskAmtSum: '0' }] },
};
const listPayload = {
  status: true,
  message: '목록',
  result: {
    taskList: [],
    listMetaObj: { page: 1, size: 5, sort: 'insert_dt_desc', q: '', taskSt: '', totalCount: 0 },
  },
};
const task = {
  taskId: 42,
  taskNm: '업무',
  taskSt: 'ready',
  taskDesc: '',
  taskAmt: '1',
  tagJson: [],
  insertDt: '2026-12-24T14:30:00.000+00:00',
  updateDt: '2026-12-24T14:30:00.000+00:00',
};
const profile = {
  userId: 'user',
  userNm: '사용자',
  emailTxt: 'user@example.invalid',
  roleCd: 'user',
  emailNotifyYn: true,
  pushNotifyYn: false,
  smsNotifyYn: false,
};
const accepted = { status: true, message: '완료', result: { accepted: true } };

test('exposes three runtime methods and no operation registry', () => {
  expect(Object.keys(Api).sort()).toEqual(['loadData', 'useGet', 'usePost']);
});

test('loadData returns void, uses the request client and hydrates only that cache', async () => {
  const context = createRouteContext();
  context.apiClient = vi.fn(async () => Response.json(stats));
  const loadResult = await Api.loadData(context, GET_STATS);
  expect(loadResult).toBeUndefined();
  expect(context.apiClient).toHaveBeenCalledOnce();
  expect(context.queryClient.getQueryData(queryKey(GET_STATS))).toEqual(stats);
  expect(createRouteContext().queryClient.getQueryData(queryKey(GET_STATS))).toBeUndefined();
});

test('useGet injects the router client and applies enabled and select overrides', async () => {
  const context = createRouteContext();
  context.apiClient = vi.fn(async () => Response.json(stats));
  renderHarness(<GetHarness isEnabled={false} />, context);
  expect(context.apiClient).not.toHaveBeenCalled();
  expect(container.textContent).toBe('none');
  didSelect = false;
  renderHarness(<GetHarness isEnabled />, context);
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
  expect(context.apiClient).toHaveBeenCalledOnce();
  expect(container.textContent).toBe('4');
  expect(didSelect).toBe(true);
});

/** 실패 통지 하네스 계약 */
interface FailureHarnessProps {
  /** 실패를 받을 함수 */
  onFailure: (issue: ApiErrorInfo) => void;
}

/** 조회 실패 통지 하네스 */
const FailureHarness = ({ onFailure }: FailureHarnessProps) => {
  Api.useGet(GET_TASK, { path: { taskId: 1 } }, { inlineError: true, onFailure });
  return null;
};

test('useGet reports each failed request once and stays silent on success and cancellation', async () => {
  const context = createRouteContext();
  const taskKey = queryKey(GET_TASK, { path: { taskId: 1 } });
  const missing = { status: false, code: 'TASK_404_NOT_FOUND', message: '업무가 없습니다.' };
  const task = {
    taskId: 1,
    taskNm: '업무',
    taskDesc: '',
    taskSt: 'ready',
    taskAmt: '0',
    tagJson: [],
    insertDt: '2026-12-24T14:30:00.000+00:00',
    updateDt: '2026-12-24T14:30:00.000+00:00',
  };
  const transport = vi.fn(async (request: Request): Promise<Response> => {
    request.signal.throwIfAborted();
    return Response.json(missing, { status: 404 });
  });
  context.apiClient = transport;
  const onFailure = vi.fn<(issue: ApiErrorInfo) => void>();
  const refetch = () => act(() => context.queryClient.refetchQueries({ queryKey: taskKey, exact: true }));
  renderHarness(<FailureHarness onFailure={onFailure} />, context);
  await act(() => vi.waitFor(() => expect(context.queryClient.getQueryState(taskKey)?.status).toBe('error')));
  expect(onFailure).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ code: 'TASK_404_NOT_FOUND', message: '업무가 없습니다.', isCanceled: false }),
  );
  // Rendering the same failure again is not another failure.
  renderHarness(<FailureHarness onFailure={onFailure} />, context);
  expect(onFailure).toHaveBeenCalledTimes(1);
  await refetch();
  expect(onFailure).toHaveBeenCalledTimes(2);

  transport.mockResolvedValueOnce(Response.json({ status: true, message: '', result: task }));
  await refetch();
  expect(context.queryClient.getQueryState(taskKey)?.status).toBe('success');
  expect(onFailure).toHaveBeenCalledTimes(2);

  transport.mockImplementationOnce(
    (request) =>
      new Promise((_, reject) => {
        request.signal.addEventListener('abort', () => reject(request.signal.reason));
      }),
  );
  const pending = refetch();
  await vi.waitFor(() => expect(transport).toHaveBeenCalledTimes(4));
  await act(() => context.queryClient.cancelQueries({ queryKey: taskKey, exact: true }));
  await pending;
  expect(onFailure).toHaveBeenCalledTimes(2);
  expect(context.notificationStore.getState().notificationList).toHaveLength(0);
});

test('usePost injects the client after caller fields, invalidates once and emits one success toast', async () => {
  const context = createRouteContext();
  const otherFetch = vi.fn<typeof fetch>();
  const transport = vi.fn<typeof fetch>().mockResolvedValue(Response.json(accepted));
  context.apiClient = transport;
  const invalidate = vi.spyOn(context.queryClient, 'invalidateQueries');
  context.queryClient.setQueryData(['facade-invalidate'], { count: 1 });
  renderHarness(
    <PostHarness
      postOptions={{ invalidateKeys: [['facade-invalidate']], successMessage: '저장했습니다.', showLoading: false }}
      overrideClient={otherFetch}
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
  if (!(request instanceof Request)) throw new Error('Expected a BFF request');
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
  context.apiClient = async () => {
    const deferred = createDeferred();
    deferredList.push(deferred);
    await deferred.promise;
    return Response.json(accepted);
  };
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

test('extractApiError keeps every server envelope verbatim and writes its own text only without one', () => {
  const requestId = '2e4a7d7e-0f0b-4a5e-9b7c-8d9e0f1a2b3c';
  for (const [code, message, httpStatus] of [
    ['TASK_500', '서버 오류입니다.', 500],
    ['BFF_503', '서비스에 일시적으로 연결할 수 없습니다.', 503],
  ] as const)
    expect(extractApiError({ status: false, code, message, httpStatus, requestId, stack: 'private' })).toEqual({
      code,
      message,
      httpStatus,
      retryAfter: undefined,
      requestId,
      isCanceled: false,
    });
  const transport = '서비스에 일시적으로 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.';
  expect(extractApiError(new TypeError('fetch failed'))).toMatchObject({ code: 'API_TRANSPORT', message: transport });
  expect(
    extractApiError(Object.assign(new TypeError('connect ECONNREFUSED 10.0.0.5:4102'), { code: 'ECONNREFUSED' })),
  ).toMatchObject({ code: 'API_TRANSPORT', message: transport });
  expect(extractApiError({ httpStatus: 502 })).toMatchObject({ code: 'BFF_502', message: transport });
  for (const error of [new DOMException('aborted', 'AbortError'), new TypeError('offline'), { httpStatus: 502 }]) {
    const projected = extractApiError(error);
    expect(extractApiError(projected)).toEqual(projected);
  }
  expect(extractApiError(new DOMException('aborted', 'AbortError')).isCanceled).toBe(true);
});

const FacadeErrorHarness = ({ inlineError }: { inlineError?: boolean }) => {
  const revoke = Api.usePost(REVOKE_ALL, { inlineError, showLoading: false });
  const statsQuery = Api.useGet(GET_STATS, undefined, { inlineError });
  return (
    <button type="button" onClick={() => void revoke.mutateAsync({}).catch(() => undefined)}>
      {statsQuery.isError ? '조회 실패' : '조회 중'}
    </button>
  );
};

test.each([
  [undefined, 'a business error', 2],
  [undefined, 'a transport failure', 1],
  [undefined, 'a cancellation', 0],
  [true, 'a business error', 0],
  [true, 'a transport failure', 0],
] as const)(
  'inlineError %s with %s raises %i central alarms for one read and one write',
  async (inlineError, kind, count) => {
    const context = createRouteContext();
    context.apiClient = async (request) => {
      if (kind === 'a transport failure') throw new TypeError('offline');
      if (kind === 'a cancellation') throw new DOMException('stop', 'AbortError');
      const code = request.method === 'GET' ? 'READ_409' : 'WRITE_409';
      return Response.json({ status: false, code, message: '서버 문구', requestId: null }, { status: 409 });
    };
    renderHarness(<FacadeErrorHarness inlineError={inlineError} />, context);
    await act(async () => {
      container.querySelector('button')?.click();
      await vi.waitFor(() => expect(context.queryClient.isFetching() + context.queryClient.isMutating()).toBe(0));
    });
    expect(context.notificationStore.getState().notificationList).toHaveLength(count);
  },
);

test('preserves distinct omitted, empty and filtered dashboard query keys through SSR', async () => {
  const server = getRouter();
  const browser = getRouter();
  const { queryClient } = server.options.context;
  const variants = [undefined, {}, { taskSt: 'ready', page: 3, q: '한글' }, { q: null }];
  for (const [index, query] of variants.entries()) {
    queryClient.setQueryData(queryKey(LIST_TASKS, { query }), {
      status: true,
      message: `response-${index}`,
      result: {
        taskList: [],
        listMetaObj: {
          ...listPayload.result.listMetaObj,
          q: query?.q ?? '',
          taskSt: query?.taskSt ?? '',
          page: query?.page ?? 1,
        },
      },
    });
  }
  await Api.loadData(server.options.context, LIST_TASKS);
  const snapshot = await server.options.dehydrate?.();
  expect(snapshot?.routeQueryList).toHaveLength(variants.length);
  await browser.options.hydrate?.(JSON.parse(JSON.stringify(snapshot)));
  for (const [index, query] of variants.entries()) {
    const key = queryKey(LIST_TASKS, { query });
    expect(browser.options.context.queryClient.getQueryData(key)).toMatchObject({ message: `response-${index}` });
  }
});

test('two routers keep notification stores and landing membership isolated', async () => {
  const routerA = getRouter();
  const routerB = getRouter();
  expect(routerA.options.context.notificationStore).not.toBe(routerB.options.context.notificationStore);
  routerA.options.context.notificationStore.getState().notifyError({ code: 'A', message: 'A 라우터' });
  expect(routerB.options.context.notificationStore.getState().notificationList).toHaveLength(0);
  const membershipKey = queryKey(GET_SESSION);
  routerA.options.context.queryClient.setQueryData(membershipKey, true);
  const hydrationA = await routerA.options.dehydrate?.();
  const hydrationB = await routerB.options.dehydrate?.();
  expect(hydrationA?.landingMembership).toBe(true);
  expect(hydrationB?.landingMembership).toBeUndefined();
  routerA.options.context.apiClient = async () => new Response(null, { status: 503 });
  await expect(Api.loadData(routerA.options.context, GET_SESSION)).rejects.toMatchObject({ httpStatus: 503 });
  expect(routerA.options.context.queryClient.getQueryData(membershipKey)).toBe(true);
  expect((await routerA.options.dehydrate?.())?.landingMembership).toBeUndefined();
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
    tab.notificationStore.getState().notifyError({ code: 'A', message: '정리 대상' });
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

test('parallel dashboard preload leaves the failure to the route error screen', async () => {
  const context = getRouter().options.context;
  const transport = vi.fn().mockRejectedValue(new TypeError('network'));
  context.apiClient = transport;
  await expect(loadDashboard({ context })).rejects.toMatchObject({ code: 'API_TRANSPORT' });
  expect(transport).toHaveBeenCalledTimes(2);
  expect(context.notificationStore.getState().notificationList).toHaveLength(0);
});

/** @description 실제 조회와 삭제 요청의 전송 설정 검증 */
const ProjectionHarness = ({
  readParams,
  deleteParams,
}: {
  readParams: { query: { page: number } };
  deleteParams: { path: { taskId: number } };
}) => {
  const list = Api.useGet(LIST_TASKS, readParams);
  const remove = Api.usePost(DELETE_TASK, { showLoading: false });
  return (
    <button type="button" disabled={!list.data} onClick={() => void remove.mutateAsync(deleteParams)}>
      삭제
    </button>
  );
};

/** @description 로그인 호출의 동시 진행 상태 검증 */
const SensitiveHarness = ({ showLoading }: { showLoading: boolean }) => {
  const login = Api.usePost(LOGIN, { showLoading });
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
const UnknownWriteHarness = () => {
  Api.usePost({ ...LOGIN });
  return null;
};

const UnknownReadHarness = () => {
  Api.useGet({ ...GET_SESSION });
  return null;
};

test('rejects unregistered operations before cache or transport even when the method and path match', async () => {
  const context = createRouteContext();
  context.apiClient = vi.fn();
  const custom = vi.fn();
  await expect(Api.loadData(context, { ...GET_TASK }, { path: { taskId: 7 } })).rejects.toThrow(
    'Unregistered API operation',
  );
  await expect(Api.loadData(context, Object.freeze({ ...GET_SESSION }))).rejects.toThrow('Unregistered API operation');
  await expect(Api.loadData(context, custom as never, { query: { page: 2 } } as never)).rejects.toThrow(
    'Unregistered API operation',
  );
  expect(() => renderHarness(<UnknownReadHarness />, context)).toThrow('Unregistered API operation');
  expect(custom).not.toHaveBeenCalled();
  expect(context.queryClient.getQueryCache().getAll()).toHaveLength(0);
  expect(context.apiClient).not.toHaveBeenCalled();
});

test('unregistered writes reject before mutation creation, cache or transport', () => {
  const context = createRouteContext();
  context.apiClient = vi.fn();
  const mutationEvent = vi.fn();
  const unsubscribe = context.queryClient.getMutationCache().subscribe(mutationEvent);
  try {
    expect(() => renderHarness(<UnknownWriteHarness />, context)).toThrow('Unregistered API operation');
    expect(context.apiClient).not.toHaveBeenCalled();
    expect(mutationEvent).not.toHaveBeenCalled();
    expect(context.notificationStore.getState().notificationList).toHaveLength(0);
  } finally {
    unsubscribe();
  }
});

test('a failed loader throws only displayable values and raises no alarm', async () => {
  const context = createRouteContext();
  context.apiClient = vi.fn().mockRejectedValue(new TypeError('offline'));
  const failure: unknown = await Api.loadData(context, GET_STATS).catch((error: unknown) => error);
  expect(failure).toEqual({
    code: 'API_TRANSPORT',
    message: '서비스에 일시적으로 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.',
    isCanceled: false,
  });
  expect(context.notificationStore.getState().notificationList).toHaveLength(0);
});

test('indirect transport options cannot change the canonical key, client or bodyless delete', async () => {
  const context = getRouter().options.context;
  const transport = vi
    .fn()
    .mockResolvedValueOnce(Response.json(listPayload))
    .mockResolvedValueOnce(Response.json({ status: true, message: '삭제', result: { taskId: 42 } }))
    .mockResolvedValueOnce(Response.json(stats));
  context.apiClient = transport;
  const override = vi.fn();
  const extras = {
    client: override,
    fetch: override,
    baseUrl: 'https://other.invalid',
    method: 'PUT',
    queryKey: ['foreign'],
    queryFn: override,
    body: { taskNm: 'unapproved' },
    headers: { Authorization: 'foreign', 'Idempotency-Key': 'not-for-delete' },
  };
  const readParams = { ...extras, path: { taskId: 777 }, query: { page: 2 } } as { query: { page: number } };
  const deleteParams = { ...extras, query: { page: 42 }, path: { taskId: 42 } } as { path: { taskId: number } };
  await Api.loadData(context, LIST_TASKS, readParams);
  const key = queryKey(LIST_TASKS, { query: readParams.query });
  expect(context.queryClient.getQueryData(key)).toEqual(listPayload);
  renderHarness(<ProjectionHarness readParams={readParams} deleteParams={deleteParams} />, context);
  await act(async () => container.querySelector('button')?.click());
  expect(override).not.toHaveBeenCalled();
  expect(transport).toHaveBeenCalledTimes(2);
  const [get, post] = transport.mock.calls.map(([request]) => request as Request);
  expect(get.url).toBe('http://bff.invalid/api/bff/api/v1/task?page=2');
  expect(post.url).toBe('http://bff.invalid/api/bff/api/v1/task/42/delete');
  expect(post.method).toBe('POST');
  expect(post.body).toBeNull();
  expect(post.headers.has('content-type')).toBe(false);
  expect(post.headers.has('authorization')).toBe(false);
  expect(post.headers.has('idempotency-key')).toBe(false);
  await Api.loadData(context, GET_STATS, readParams as never);
  expect(context.queryClient.getQueryData(queryKey(GET_STATS))).toEqual(stats);
  expect(transport.mock.calls[2][0].url).toBe('http://bff.invalid/api/bff/api/v1/task/stats');
});

test.each([true, false])('older completion never clears newer credentials or loading: %s', async (showLoading) => {
  const context = getRouter().options.context;
  const first = deferredFailure();
  const second = deferredFailure();
  context.apiClient = vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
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

/** @description 각 쓰기를 실제 훅으로 연결하고 React 처리 뒤 정산 결과 관찰 */
const WriteHarness = ({
  expose,
  taskId = 42,
}: {
  expose: (write: () => Promise<unknown>) => void;
  taskId?: number;
}) => {
  const login = Api.usePost(LOGIN);
  const logout = Api.usePost(LOGOUT);
  const revoke = Api.usePost(REVOKE_ALL);
  const signup = Api.usePost(SIGNUP);
  const request = Api.usePost(REQUEST_RESET, { invalidateKeys: [['mail']], successMessage: '발송했습니다.' });
  const complete = Api.usePost(COMPLETE_RESET);
  const password = Api.usePost(CHANGE_PASSWORD);
  const create = Api.usePost(CREATE_TASK, { invalidateKeys: [queryKey(LIST_TASKS)] });
  const update = Api.usePost(UPDATE_TASK, { invalidateKeys: [queryKey(LIST_TASKS)] });
  const remove = Api.usePost(DELETE_TASK);
  const save = Api.usePost(UPDATE_PROFILE);
  const headers = { 'Idempotency-Key': 'retry-key' };
  return (
    <>
      <button
        type="button"
        onClick={() =>
          expose(() => login.mutateAsync({ body: { username: 'user', password: 'password1', rememberMe: true } }))
        }
      >
        로그인
      </button>
      <button type="button" onClick={() => expose(() => logout.mutateAsync({}))}>
        로그아웃
      </button>
      <button type="button" onClick={() => expose(() => revoke.mutateAsync({}))}>
        모두 해제
      </button>
      <button
        type="button"
        onClick={() =>
          expose(() =>
            signup.mutateAsync({
              headers,
              body: { userNm: '사용자', emailTxt: 'user@example.invalid', password: 'password1' },
            }),
          )
        }
      >
        가입
      </button>
      <button
        type="button"
        onClick={() => expose(() => request.mutateAsync({ body: { email: 'user@example.invalid' } }))}
      >
        메일
      </button>
      <button
        type="button"
        onClick={() => expose(() => complete.mutateAsync({ body: { newPassword: 'password2' }, resetToken: 'reset' }))}
      >
        재설정
      </button>
      <button
        type="button"
        onClick={() =>
          expose(() => password.mutateAsync({ body: { currentPassword: 'password1', newPassword: 'password2' } }))
        }
      >
        비밀번호
      </button>
      <button
        type="button"
        onClick={() => expose(() => create.mutateAsync({ headers, body: { taskNm: '업무', taskSt: 'ready' } }))}
      >
        등록
      </button>
      <button
        type="button"
        onClick={() => expose(() => update.mutateAsync({ path: { taskId }, body: { taskAmt: '0' } }))}
      >
        수정
      </button>
      <button type="button" onClick={() => expose(() => remove.mutateAsync({ path: { taskId } }))}>
        삭제
      </button>
      <button type="button" onClick={() => expose(() => save.mutateAsync({ body: { emailNotifyYn: false } }))}>
        알림
      </button>
    </>
  );
};

const writes = [
  ['로그인', '/auth/login', 204, undefined, { username: 'user', password: 'password1', rememberMe: true }],
  ['로그아웃', '/auth/logout', 204, undefined, undefined],
  ['모두 해제', '/auth/revoke-all', 204, undefined, undefined],
  [
    '가입',
    '/api/v1/auth/signup',
    201,
    { userId: 'user', userNm: '사용자' },
    { userNm: '사용자', emailTxt: 'user@example.invalid', password: 'password1' },
  ],
  ['메일', '/api/v1/auth/password-reset/request', 200, { accepted: true }, { email: 'user@example.invalid' }],
  [
    '재설정',
    '/api/v1/auth/password-reset/complete',
    200,
    { completed: true },
    { token: 'reset', newPassword: 'password2' },
  ],
  [
    '비밀번호',
    '/api/v1/auth/password-change',
    200,
    { changed: true },
    { currentPassword: 'password1', newPassword: 'password2' },
  ],
  ['등록', '/api/v1/task', 201, task, { taskNm: '업무', taskSt: 'ready' }],
  ['수정', '/api/v1/task/42/update', 200, task, { taskAmt: '0' }],
  ['삭제', '/api/v1/task/42/delete', 200, { taskId: 42 }, undefined],
  ['알림', '/api/v1/profile/me/update', 200, profile, { emailNotifyYn: false }],
] as const;

test.each(writes)(
  '%s: projects the exact request and requires the promised HTTP status and shape',
  async (label, path, status, result, body) => {
    const context = createRouteContext();
    const payload = { status: true, message: '완료', result };
    const transport = vi
      .fn<(request: Request) => Promise<Response>>()
      .mockResolvedValueOnce(status === 204 ? new Response(null, { status }) : Response.json(payload, { status }))
      .mockResolvedValueOnce(Response.json(payload, { status: status === 200 ? 201 : 200 }))
      .mockResolvedValueOnce(
        status === 204 ? Response.json({}) : Response.json({ ...payload, result: { taskId: 41 } }, { status }),
      );
    context.apiClient = transport;
    const expose = vi.fn<(write: () => Promise<unknown>) => void>();
    renderHarness(<WriteHarness expose={expose} />, context);
    act(() =>
      Array.from(container.querySelectorAll('button'))
        .find((button) => button.textContent === label)
        ?.click(),
    );
    const write = expose.mock.calls[0][0];
    const invalidate = vi.spyOn(context.queryClient, 'invalidateQueries');
    await act(async () => {
      const saved = await write();
      if (label === '등록') expect(saved).toBe(42);
      if (label === '등록' || label === '수정') expect(invalidate).toHaveBeenCalledOnce();
      invalidate.mockClear();
      await expect(write()).rejects.toThrow();
      await expect(write()).rejects.toThrow();
    });
    expect(invalidate).not.toHaveBeenCalled();
    const request = transport.mock.calls[0][0];
    expect(request.method).toBe('POST');
    expect(new URL(request.url).pathname).toBe(`/api/bff${path}`);
    expect(request.headers.get('idempotency-key')).toBe(status === 201 ? 'retry-key' : null);
    if (body) {
      expect(request.headers.get('content-type')).toBe('application/json');
      expect(await request.json()).toEqual(body);
    } else {
      expect(request.body).toBeNull();
      expect(request.headers.has('content-type')).toBe(false);
    }
    expect(context.queryClient.getMutationCache().getAll()).toHaveLength(0);
  },
);

test.each([1, 2])(
  'expands dashboard path %i through the registered detail, update and delete contracts',
  async (taskId) => {
    const context = createRouteContext();
    const result = { ...task, taskId, tagJson: taskId === 1 ? [] : ['태그', '+'] };
    const transport = vi
      .fn<(request: Request) => Promise<Response>>()
      .mockResolvedValueOnce(Response.json({ status: true, message: '', result }))
      .mockResolvedValueOnce(Response.json({ status: true, message: '', result: { ...result, taskAmt: '0' } }))
      .mockResolvedValueOnce(Response.json({ status: true, message: '', result: { taskId } }))
      .mockResolvedValueOnce(Response.json({ status: true, message: '', result: { ...result, taskId: 3 - taskId } }))
      .mockResolvedValueOnce(Response.json({ status: true, message: '', result: { id: taskId } }));
    context.apiClient = transport;
    await Api.loadData(context, GET_TASK, { path: { taskId } });
    expect(context.queryClient.getQueryData(queryKey(GET_TASK, { path: { taskId } }))).toMatchObject({ result });
    const expose = vi.fn<(write: () => Promise<unknown>) => void>();
    renderHarness(<WriteHarness taskId={taskId} expose={expose} />, context);
    for (const label of ['수정', '삭제'])
      act(() =>
        Array.from(container.querySelectorAll('button'))
          .find((button) => button.textContent === label)
          ?.click(),
      );
    const [[update], [remove]] = expose.mock.calls;
    await act(async () => {
      expect(await update()).toMatchObject({ result: { ...result, taskAmt: '0' } });
      await remove();
    });
    const url = `http://bff.invalid/api/bff/api/v1/task/${taskId}`;
    expect(transport.mock.calls.map(([request]) => [request.method, request.url])).toEqual([
      ['GET', url],
      ['POST', `${url}/update`],
      ['POST', `${url}/delete`],
    ]);
    const [[detail], [changed], [deleted]] = transport.mock.calls;
    expect(detail.body).toBeNull();
    expect(await changed.json()).toEqual({ taskAmt: '0' });
    expect(deleted.body).toBeNull();
    expect(deleted.headers.has('content-type')).toBe(false);
    for (const request of [detail, changed, deleted]) expect(request.headers.has('idempotency-key')).toBe(false);
    const invalidate = vi.spyOn(context.queryClient, 'invalidateQueries');
    await act(async () => {
      await expect(update()).rejects.toThrow('Unexpected task ID');
      await expect(remove()).rejects.toThrow('Unexpected deleted task ID');
    });
    expect(invalidate).not.toHaveBeenCalled();
  },
);

interface TaskWrites {
  create: Api.PostResult<typeof CREATE_TASK>;
  update: Api.PostResult<typeof UPDATE_TASK>;
  remove: Api.PostResult<typeof DELETE_TASK>;
}

/** @description 타입 경계를 우회한 입력도 실제 업무 뮤테이션과 전송을 거쳐 관찰 */
const TaskInputHarness = ({ expose }: { expose: (writes: TaskWrites) => void }) => {
  const create = Api.usePost(CREATE_TASK);
  const update = Api.usePost(UPDATE_TASK);
  const remove = Api.usePost(DELETE_TASK);
  return (
    <button type="button" onClick={() => expose({ create, update, remove })}>
      저장
    </button>
  );
};

const getTaskWrites = (context: ApiRouteContext): TaskWrites => {
  const expose = vi.fn<(writes: TaskWrites) => void>();
  renderHarness(<TaskInputHarness expose={expose} />, context);
  act(() => container.querySelector('button')?.click());
  return expose.mock.calls[0][0];
};

test('projects only submitted task fields and allows a retry key only on create', async () => {
  const context = createRouteContext();
  const reply = { status: true, message: '완료', result: task };
  const transport = vi
    .fn<(request: Request) => Promise<Response>>(async () => Response.json(reply))
    .mockResolvedValueOnce(Response.json(reply, { status: 201 }));
  context.apiClient = transport;
  const { create, update } = getTaskWrites(context);
  const headers = { 'Idempotency-Key': 'retry-key', Authorization: 'foreign' };
  const body = { taskNm: '업무', taskSt: 'ready', tagJson: ['태그'] };
  const patches = [{ taskAmt: null }, { taskDesc: '' }, { tagJson: [] }];
  await act(async () => {
    await create.mutateAsync({ headers, body: { ...body, taskId: 99 } } as never);
    for (const patch of patches)
      await update.mutateAsync({ path: { taskId: 42 }, headers, body: { ...patch, taskId: 99 } } as never);
  });
  const url = 'http://bff.invalid/api/bff/api/v1/task';
  const expected = [body, ...patches];
  expect(transport).toHaveBeenCalledTimes(expected.length);
  for (const [index, [request]] of transport.mock.calls.entries()) {
    expect(request.method).toBe('POST');
    expect(request.url).toBe(index === 0 ? url : `${url}/42/update`);
    expect(request.headers.has('authorization')).toBe(false);
    expect(request.headers.get('idempotency-key')).toBe(index === 0 ? 'retry-key' : null);
    expect(await request.json()).toEqual(expected[index]);
  }
});

test('rejects a malformed list query before transport, including an explicit null', async () => {
  const context = createRouteContext();
  context.apiClient = vi.fn();
  for (const query of [null, '', 0, false, 'page=1', { page: 1.5 }, { sort: 1 }])
    await expect(Api.loadData(context, LIST_TASKS, { query } as never)).rejects.toThrow();
  expect(context.apiClient).not.toHaveBeenCalled();
  expect(context.queryClient.getQueryCache().getAll()).toHaveLength(0);
});

test('rejects missing, fractional or out-of-range write targets before transport', async () => {
  const context = createRouteContext();
  context.apiClient = vi.fn();
  const { update, remove } = getTaskWrites(context);
  const body = { taskNm: '업무', taskSt: 'ready' };
  await expect(update.mutateAsync({ body } as never)).rejects.toThrow();
  await expect(remove.mutateAsync({} as never)).rejects.toThrow();
  for (const taskId of [undefined, 0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1, true, '1']) {
    const path = { taskId } as never;
    await expect(update.mutateAsync({ path, body })).rejects.toThrow('Invalid task ID');
    await expect(remove.mutateAsync({ path })).rejects.toThrow('Invalid task ID');
  }
  expect(context.apiClient).not.toHaveBeenCalled();
});

test('leaves incomplete create bodies to server validation when callers bypass the type contract', async () => {
  const context = createRouteContext();
  const transport = vi.fn<(request: Request) => Promise<Response>>(async () =>
    Response.json({ status: false, code: 'TASK_422', message: '입력 오류' }, { status: 422 }),
  );
  context.apiClient = transport;
  const { create } = getTaskWrites(context);
  const bodies = [{ taskNm: '업무' }, { taskSt: 'ready' }];
  await act(async () => {
    for (const body of bodies)
      await expect(create.mutateAsync({ body } as never)).rejects.toMatchObject({ httpStatus: 422 });
  });
  expect(await Promise.all(transport.mock.calls.map(([request]) => request.json()))).toEqual(bodies);
});

test('rejects invalid task targets and unresolved templates before transport', async () => {
  const context = createRouteContext();
  context.apiClient = vi.fn();
  const signal = new AbortController().signal;
  for (const path of [{}, ...[0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1, true, '1'].map((taskId) => ({ taskId }))])
    await expect(Api.loadData(context, GET_TASK, { path } as never)).rejects.toThrow();
  const request = { path: { taskId: 1 } };
  for (const operation of [GET_TASK, UPDATE_TASK, DELETE_TASK]) {
    expect(buildTarget(operation, request)).toBe(operation.path.replace('{taskId}', '1'));
    expect(() => buildTarget(operation, {})).toThrow('Unresolved API path');
    for (const replacement of ['{id}', '{taskId}/{taskId}', '2', '']) {
      const path = operation.path.replace('{taskId}', replacement);
      expect(() => buildTarget({ path }, request)).toThrow('Unresolved API path');
    }
    await expect(sendRequest(context, operation, {}, signal)).rejects.toThrow('Unresolved API path');
  }
  expect(buildTarget(LIST_TASKS, {})).toBe('/api/v1/task');
  expect(() => buildTarget(LIST_TASKS, request)).toThrow('Unresolved API path');
  expect(context.apiClient).not.toHaveBeenCalled();
  expect(context.queryClient.getQueryCache().getAll()).toHaveLength(0);
});

test.each(['asc', 'desc'])(
  'rejects malformed or mismatched task %s payloads before caching and on both SSR boundaries',
  async (direction) => {
    const server = getRouter();
    const context = server.options.context;
    const { queryClient } = context;
    const sort = `task_nm_${direction}`;
    const query = { sort, taskSt: 'ready' };
    const meta = { ...listPayload.result.listMetaObj, ...query, totalCount: 1 };
    const valid = { ...listPayload, result: { taskList: [task], listMetaObj: meta } };
    const invalid = [
      { ...valid.result, listMetaObj: { ...meta, sort: 'task_amt_asc' } },
      { ...valid.result, listMetaObj: { ...meta, taskSt: 'done' } },
      { ...valid.result, listMetaObj: { ...meta, totalCount: undefined } },
      { ...valid.result, taskList: [{ ...task, taskId: 0 }] },
      { ...valid.result, taskList: [{ ...task, taskSt: 'unknown' }] },
      ...[0, 1.5, null, '', '-0', '01', '1.50', '1e3', '1,000'].map((taskAmt) => ({
        ...valid.result,
        taskList: [{ ...task, taskAmt }],
      })),
      { ...valid.result, taskList: [{ ...task, tagJson: ['태그', 1] }] },
      { ...valid.result, taskList: [{ ...task, tagJson: '["태그"]' }] },
      { ...valid.result, taskList: [{ ...task, insertDt: null }] },
      { ...valid.result, taskList: [{ ...task, updateDt: undefined }] },
    ];
    const key = queryKey(LIST_TASKS, { query });
    for (const result of invalid) {
      context.apiClient = async () => Response.json({ ...valid, result });
      await expect(Api.loadData(context, LIST_TASKS, { query })).rejects.toThrow();
      expect(queryClient.getQueryData(key)).toBeUndefined();
    }
    const oldStats = {
      ...stats,
      result: { ...stats.result, taskStSummaryList: [{ taskSt: 'ready', count: 4, taskAmtSum: '0' }] },
    };
    for (const result of [
      oldStats.result,
      { ...stats.result, totalTaskAmt: 0 },
      { ...stats.result, taskStSummaryList: [{ taskSt: 'ready', taskCnt: 4, taskAmtSum: 0 }] },
    ]) {
      context.apiClient = async () => Response.json({ ...stats, result });
      await expect(Api.loadData(context, GET_STATS)).rejects.toThrow();
    }
    const malformed = [
      { query: { pageSize: 5 }, payload: listPayload },
      ...invalid.map((result, index) => ({ query: { ...query, page: index + 2 }, payload: { ...valid, result } })),
    ];
    for (const entry of malformed) queryClient.setQueryData([LIST_TASKS, { query: entry.query }], entry.payload);
    queryClient.setQueryData(queryKey(GET_STATS), oldStats);
    queryClient.setQueryData(key, valid);
    const snapshot = await server.options.dehydrate?.();
    expect(snapshot?.routeQueryList).toEqual([{ query, payload: valid }]);
    expect(snapshot?.dashboardStats).toBeUndefined();
    const browser = getRouter();
    await browser.options.hydrate?.(
      JSON.parse(
        JSON.stringify({
          ...snapshot,
          routeQueryList: [{ query, payload: valid }, ...malformed],
          dashboardStats: oldStats,
        }),
      ),
    );
    const restored = browser.options.context.queryClient;
    expect(restored.getQueryData(key)).toEqual(valid);
    expect(restored.getQueryCache().getAll()).toHaveLength(1);
    expect(restored.getQueryData(queryKey(GET_STATS))).toBeUndefined();
  },
);

test.each(['task_nm_asc', 'task_nm_desc', 'insert_dt_asc', 'insert_dt_desc', 'task_amt_asc', 'task_amt_desc'])(
  'sends an explicit API sort=%s independently of the task-list screen URL',
  async (sort) => {
    const context = createRouteContext();
    const query = { taskSt: 'ready', sort };
    const listMetaObj = { ...listPayload.result.listMetaObj, ...query };
    const payload = { ...listPayload, result: { ...listPayload.result, listMetaObj } };
    const transport = vi.fn<(request: Request) => Promise<Response>>().mockResolvedValueOnce(Response.json(payload));
    context.apiClient = transport;
    await Api.loadData(context, LIST_TASKS, { query });
    expect(transport).toHaveBeenCalledOnce();
    expect(transport.mock.calls[0][0].url).toBe(`http://bff.invalid/api/bff/api/v1/task?taskSt=ready&sort=${sort}`);
    expect(context.queryClient.getQueryData(queryKey(LIST_TASKS, { query }))).toEqual(payload);
  },
);

test('GET contracts reject wrong IDs, malformed successes and non-success statuses without caching payloads', async () => {
  const context = createRouteContext();
  const transport = vi
    .fn<(request: Request) => Promise<Response>>()
    .mockResolvedValueOnce(Response.json({ authenticated: false }))
    .mockResolvedValueOnce(Response.json(stats))
    .mockResolvedValueOnce(Response.json(listPayload))
    .mockResolvedValueOnce(Response.json({ status: true, message: '상세', result: task }))
    .mockResolvedValueOnce(Response.json({ status: true, message: '내 정보', result: profile }))
    .mockResolvedValueOnce(Response.json({ authenticated: 'yes' }))
    .mockResolvedValueOnce(Response.json({ ...stats, result: { ...stats.result, taskStSummaryList: [null] } }))
    .mockResolvedValueOnce(Response.json({ ...listPayload, result: { ...listPayload.result, taskList: [{}] } }))
    .mockResolvedValueOnce(Response.json({ status: true, message: '다른 업무', result: { ...task, taskId: 41 } }))
    .mockResolvedValueOnce(
      Response.json({ status: true, message: '내 정보', result: { ...profile, emailNotifyYn: 'true' } }),
    )
    .mockResolvedValueOnce(Response.json(stats, { status: 201 }))
    .mockResolvedValueOnce(Response.json({ ...stats, status: false }))
    .mockResolvedValueOnce(new Response('not-json', { status: 200 }));
  context.apiClient = transport;
  const reads = [
    () => Api.loadData(context, GET_SESSION),
    () => Api.loadData(context, GET_STATS),
    () => Api.loadData(context, LIST_TASKS, { query: { q: '한 글', page: 2 } }),
    () => Api.loadData(context, GET_TASK, { path: { taskId: 42 } }),
    () => Api.loadData(context, GET_PROFILE),
  ];
  for (const read of reads) await read();
  expect(
    transport.mock.calls.map(([request]) => [request.method, new URL(request.url).pathname, request.body]),
  ).toEqual([
    ['GET', '/api/bff/auth/session', null],
    ['GET', '/api/bff/api/v1/task/stats', null],
    ['GET', '/api/bff/api/v1/task', null],
    ['GET', '/api/bff/api/v1/task/42', null],
    ['GET', '/api/bff/api/v1/profile/me', null],
  ]);
  expect(new URL(transport.mock.calls[2][0].url).searchParams.get('q')).toBe('한 글');
  context.queryClient.clear();
  for (const read of [...reads, reads[1], reads[1], reads[1]]) await expect(read()).rejects.toThrow();
  expect(
    context.queryClient
      .getQueryCache()
      .getAll()
      .every((query) => query.state.data === undefined),
  ).toBe(true);
});

test('SSR projects approved fields and skips malformed entries independently on both sides', async () => {
  const server = getRouter();
  const browser = getRouter();
  const cache = server.options.context.queryClient;
  cache.setQueryData(queryKey(GET_PROFILE), {
    status: true,
    message: 'profile',
    result: { ...profile, private: 'never-send' },
  });
  cache.setQueryData(queryKey(GET_TASK, { path: { taskId: 42 } }), { result: task, private: 'never-send' });
  cache.setQueryData(queryKey(GET_STATS), { ...stats, result: { totalCount: 'never-send' } });
  cache.setQueryData(queryKey(LIST_TASKS, { query: { page: 2 } }), listPayload);
  const serialized = JSON.stringify(await server.options.dehydrate?.());
  expect(serialized).not.toContain('never-send');
  const snapshot = JSON.parse(serialized);
  snapshot.routeQueryList.push(
    null,
    { query: { page: '3' }, payload: listPayload },
    { query: { page: 4 }, payload: {} },
  );
  snapshot.profile.result.emailNotifyYn = 'yes';
  snapshot.landingMembership = {};
  snapshot.dashboardStats = { ...stats, status: false };
  await browser.options.hydrate?.(snapshot);
  const restored = browser.options.context.queryClient;
  expect(restored.getQueryCache().getAll()).toHaveLength(1);
  expect(restored.getQueryData(queryKey(LIST_TASKS, { query: { page: 2 } }))).toEqual(listPayload);
});

test('an old account cannot overwrite the next account’s filtered list or publish a late dashboard alarm', async () => {
  const context = createRouteContext();
  const gate = createDeferred();
  const query = { q: '한글' };
  const key = queryKey(LIST_TASKS, { query });
  const payload = {
    ...listPayload,
    result: { ...listPayload.result, listMetaObj: { ...listPayload.result.listMetaObj, q: query.q } },
  };
  context.apiClient = vi.fn(async (request) => {
    await gate.promise;
    if (request.url.endsWith('/stats'))
      return Response.json({ status: false, message: '이전 계정', code: 'TASK_429' }, { status: 429 });
    return Response.json({ ...payload, message: 'A' });
  });
  const late = Promise.allSettled([Api.loadData(context, LIST_TASKS, { query }), Api.loadData(context, GET_STATS)]);
  await vi.waitFor(() => expect(context.apiClient).toHaveBeenCalledTimes(2));
  context.identityChanges.notify();
  context.apiClient = async () => Response.json({ ...payload, message: 'B' });
  await Api.loadData(context, LIST_TASKS, { query });
  gate.resolve();
  for (const outcome of await late) {
    expect(outcome.status).toBe('rejected');
    if (outcome.status === 'rejected') expect(extractApiError(outcome.reason).isCanceled).toBe(true);
  }
  expect(context.queryClient.getQueryData(key)).toEqual({ ...payload, message: 'B' });
  expect(context.queryClient.getQueryData(queryKey(GET_STATS))).toBeUndefined();
  expect(context.notificationStore.getState().notificationList).toHaveLength(0);
});

test('identity changes cancel late reads and writes without invalidation, notifications or cross-router cancellation', async () => {
  const context = createRouteContext();
  const other = createRouteContext();
  const gate = createDeferred();
  context.apiClient = vi.fn(async (request) => {
    await gate.promise;
    return Response.json(request.method === 'GET' ? stats : accepted);
  });
  const invalidate = vi.spyOn(context.queryClient, 'invalidateQueries');
  const expose = vi.fn<(write: () => Promise<unknown>) => void>();
  renderHarness(<WriteHarness expose={expose} />, context);
  act(() =>
    Array.from(container.querySelectorAll('button'))
      .find((button) => button.textContent === '메일')
      ?.click(),
  );
  await act(async () => {
    const read = Api.loadData(context, GET_STATS);
    const write = expose.mock.calls[0][0]();
    const settled = Promise.allSettled([read, write]);
    await vi.waitFor(() => expect(context.apiClient).toHaveBeenCalledTimes(2));
    const previous = context.identityChanges.getSignal();
    context.identityChanges.notify();
    expect(previous.aborted).toBe(true);
    expect(context.identityChanges.getSignal().aborted).toBe(false);
    expect(other.identityChanges.getSignal().aborted).toBe(false);
    gate.resolve();
    const outcomes = await settled;
    for (const outcome of outcomes) {
      expect(outcome.status).toBe('rejected');
      if (outcome.status === 'rejected') expect(extractApiError(outcome.reason).isCanceled).toBe(true);
    }
  });
  expect(invalidate).not.toHaveBeenCalled();
  expect(context.queryClient.getQueryData(queryKey(GET_STATS))).toBeUndefined();
  expect(context.notificationStore.getState().notificationList).toEqual([]);
});

const RestoredHarness = () => {
  const membership = Api.useGet(GET_SESSION);
  const list = Api.useGet(LIST_TASKS, { query: { q: '한 글 & +', taskSt: undefined, page: 2 } });
  const filtered = Api.useGet(LIST_TASKS, { query: { taskSt: 'ready' } });
  const summary = Api.useGet(GET_STATS);
  const person = Api.useGet(GET_PROFILE);
  return (
    <output>
      {String(membership.data)}:{list.data?.message}:{filtered.data?.message}:{summary.data?.result.totalCount}:
      {person.data?.result.userNm}
    </output>
  );
};

test('snapshots stable argument values, restores fresh approved query keys, and invalidates only the selected prefix', async () => {
  const server = getRouter();
  const browser = getRouter();
  const serverContext = server.options.context;
  const transport = vi.fn<(request: Request) => Promise<Response>>().mockResolvedValueOnce(Response.json(listPayload));
  serverContext.apiClient = transport;
  const args = { page: 2, q: '한 글 & +', taskSt: undefined };
  Object.assign(args, { secret: 'do-not-serialize', headers: { 'X-Private': 'private-header' } });
  const pending = Api.loadData(serverContext, LIST_TASKS, { query: args });
  args.page = 9;
  args.q = 'changed';
  await pending;
  const requestUrl = new URL(transport.mock.calls[0][0].url);
  expect([...requestUrl.searchParams.entries()]).toEqual([
    ['q', '한 글 & +'],
    ['page', '2'],
  ]);
  const initialKey = queryKey(LIST_TASKS, { query: { q: '한 글 & +', page: 2 } });
  const otherKey = queryKey(LIST_TASKS, { query: { taskSt: 'ready' } });
  const detailKey = queryKey(GET_TASK, { path: { taskId: 42 } });
  const secondDetail = queryKey(GET_TASK, { path: { taskId: 43 } });
  expect(initialKey).toEqual([LIST_TASKS, { query: { q: '한 글 & +', page: 2 } }]);
  const cache = serverContext.queryClient;
  expect(cache.getQueryData(initialKey)).toEqual(listPayload);
  expect(
    JSON.stringify(
      cache
        .getQueryCache()
        .getAll()
        .map((entry) => entry.queryKey),
    ),
  ).not.toMatch(/do-not-serialize|private-header|changed|headers/);
  cache.setQueryData(otherKey, {
    ...listPayload,
    message: '두 번째',
    result: { ...listPayload.result, listMetaObj: { ...listPayload.result.listMetaObj, taskSt: 'ready' } },
  });
  cache.setQueryData(queryKey(GET_STATS), stats);
  cache.setQueryData(queryKey(GET_SESSION), true);
  cache.setQueryData(queryKey(GET_PROFILE), { status: true, message: '내 정보', result: profile });
  cache.setQueryData(detailKey, task);
  cache.setQueryData(secondDetail, { ...task, taskId: 43 });
  const serialized = JSON.stringify(await server.options.dehydrate?.());
  await browser.options.hydrate?.(JSON.parse(serialized));
  const restored = browser.options.context;
  restored.apiClient = vi.fn();
  expect(restored.queryClient.getQueryData(detailKey)).toBeUndefined();
  expect(restored.queryClient.getQueryData(otherKey)).toMatchObject({ message: '두 번째' });
  renderHarness(<RestoredHarness />, restored);
  expect(container.textContent).toBe('true:목록:두 번째:4:사용자');
  expect(restored.queryClient.getQueryData(queryKey(GET_STATS))).toEqual(stats);
  expect(restored.queryClient.getQueryData(secondDetail)).toBeUndefined();
  expect(restored.apiClient).not.toHaveBeenCalled();
  await cache.invalidateQueries({ queryKey: queryKey(LIST_TASKS) });
  for (const key of [initialKey, otherKey]) expect(cache.getQueryState(key)?.isInvalidated).toBe(true);
  for (const key of [queryKey(GET_STATS), detailKey, secondDetail])
    expect(cache.getQueryState(key)?.isInvalidated).toBe(false);
  await cache.invalidateQueries({ queryKey: detailKey, exact: true });
  expect(cache.getQueryState(detailKey)?.isInvalidated).toBe(true);
  expect(cache.getQueryState(secondDetail)?.isInvalidated).toBe(false);
});

const WrongWrite = () => {
  Api.usePost(GET_SESSION as never);
  return null;
};

test('runtime method mismatches are rejected for registered constants before a client or cache is used', async () => {
  const context = createRouteContext();
  context.apiClient = vi.fn();
  await expect(Api.loadData(context, LOGIN as unknown as typeof GET_SESSION)).rejects.toThrow(
    'Unregistered API operation',
  );
  expect(() => renderHarness(<WrongWrite />, context)).toThrow('Unregistered API operation');
  expect(context.queryClient.getQueryCache().getAll()).toHaveLength(0);
  expect(context.queryClient.getMutationCache().getAll()).toHaveLength(0);
  expect(context.apiClient).not.toHaveBeenCalled();
});
