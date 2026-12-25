// @vitest-environment happy-dom
/**
 * 파일명: tests/api/apiFacade.test.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-16
 * 설명: 세 가지 API 파사드와 중앙 오류·알림·요청 격리 계약 검증
 */

import { QueryClientProvider } from '@tanstack/react-query';
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import {
  CHANGE_PASSWORD,
  COMPLETE_RESET,
  GET_SESSION,
  LOGIN,
  LOGOUT,
  REQUEST_RESET,
  REVOKE_ALL,
  SIGNUP,
} from '../../src/features/auth/authOperations';
import { dashboardIssueKeyList } from '../../src/features/dashboard/protectedIssueKey';
import { GET_PROFILE, UPDATE_PROFILE } from '../../src/features/settings/profileOperations';
import {
  CREATE_TASK,
  DELETE_TASK,
  GET_STATS,
  GET_TASK,
  LIST_TASKS,
  UPDATE_TASK,
} from '../../src/features/tasks/taskOperations';
import type { PostOptions } from '../../src/lib/api';
import * as Api from '../../src/lib/api';
import { type ApiRouteContext, sendRequest } from '../../src/lib/api/client';
import { extractApiError } from '../../src/lib/api/extractApiError';
import { queryKey } from '../../src/lib/api/queryKey';

import { NotificationHost } from '../../src/lib/ui/NotificationHost';

import { getRouter } from '../../src/router';
import { loadDashboard } from '../../src/routes/_protected/dashboard/-loader';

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
  result: { totalCount: 4, totalAmount: 0, statusSummaryList: [{ statCd: 'ready', count: 4, amountSum: 0 }] },
};
const listPayload = {
  status: true,
  message: '목록',
  count: 0,
  result: {
    dataTemplateList: [],
    listMetaObj: { page: 1, size: 5, sort: 'reg_dt_desc', q: '', statCd: '', totalCount: 0 },
  },
};
const task = { dataNo: 42, dataNm: '업무', statCd: 'ready', dataDesc: '', amt: 1, tagJson: [], regDt: null };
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

test('preserves distinct omitted, empty and filtered dashboard query keys through SSR', async () => {
  const server = getRouter();
  const browser = getRouter();
  const { queryClient } = server.options.context;
  const variants = [undefined, {}, { statCd: 'ready', page: 3, q: '한글' }, { q: null }];
  for (const [index, query] of variants.entries()) {
    queryClient.setQueryData(queryKey(LIST_TASKS, { query }), {
      status: true,
      message: `response-${index}`,
      count: 0,
      result: {
        dataTemplateList: [],
        listMetaObj: {
          ...listPayload.result.listMetaObj,
          q: query?.q ?? '',
          statCd: query?.statCd ?? '',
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
  routerA.options.context.notificationStore.getState().notifyError('A 라우터');
  expect(routerB.options.context.notificationStore.getState().notificationList).toHaveLength(0);
  const membershipKey = queryKey(GET_SESSION);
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
  context.apiClient = transport;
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
  deleteParams: { path: { dataNo: number } };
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
  await expect(Api.loadData(context, { ...GET_TASK }, { path: { dataNo: 7 } })).rejects.toThrow(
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

test('propagates registered transport errors without a second alarm on inline reads', async () => {
  const context = createRouteContext();
  context.apiClient = vi.fn().mockRejectedValue(new TypeError('offline'));
  await expect(Api.loadData(context, GET_STATS)).rejects.toThrow('offline');
  expect(context.notificationStore.getState().notificationList).toHaveLength(0);
});

test('indirect transport options cannot change the canonical key, client or bodyless delete', async () => {
  const context = getRouter().options.context;
  const transport = vi
    .fn()
    .mockResolvedValueOnce(Response.json(listPayload))
    .mockResolvedValueOnce(Response.json({ status: true, message: '삭제', result: { dataNo: 42 } }))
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
    body: { dataNm: 'unapproved' },
    headers: { Authorization: 'foreign', 'Idempotency-Key': 'not-for-delete' },
  };
  const readParams = { ...extras, path: { dataNo: 777 }, query: { page: 2 } } as { query: { page: number } };
  const deleteParams = { ...extras, query: { page: 42 }, path: { dataNo: 42 } } as { path: { dataNo: number } };
  await Api.loadData(context, LIST_TASKS, readParams);
  const key = queryKey(LIST_TASKS, { query: readParams.query });
  expect(context.queryClient.getQueryData(key)).toEqual(listPayload);
  renderHarness(<ProjectionHarness readParams={readParams} deleteParams={deleteParams} />, context);
  await act(async () => container.querySelector('button')?.click());
  expect(override).not.toHaveBeenCalled();
  expect(transport).toHaveBeenCalledTimes(2);
  const [get, post] = transport.mock.calls.map(([request]) => request as Request);
  expect(get.url).toBe('http://bff.invalid/api/bff/api/v1/dashboard?page=2');
  expect(post.url).toBe('http://bff.invalid/api/bff/api/v1/dashboard/42/delete');
  expect(post.method).toBe('POST');
  expect(post.body).toBeNull();
  expect(post.headers.has('content-type')).toBe(false);
  expect(post.headers.has('authorization')).toBe(false);
  expect(post.headers.has('idempotency-key')).toBe(false);
  await Api.loadData(context, GET_STATS, readParams as never);
  expect(context.queryClient.getQueryData(queryKey(GET_STATS))).toEqual(stats);
  expect(transport.mock.calls[2][0].url).toBe('http://bff.invalid/api/bff/api/v1/dashboard/stats');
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
  dataNo = 42,
}: {
  expose: (write: () => Promise<unknown>) => void;
  dataNo?: number;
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
        onClick={() => expose(() => complete.mutateAsync({ body: { token: 'reset', newPassword: 'password2' } }))}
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
        onClick={() => expose(() => create.mutateAsync({ headers, body: { dataNm: '업무', statCd: 'ready' } }))}
      >
        등록
      </button>
      <button type="button" onClick={() => expose(() => update.mutateAsync({ path: { dataNo }, body: { amt: 0 } }))}>
        수정
      </button>
      <button type="button" onClick={() => expose(() => remove.mutateAsync({ path: { dataNo } }))}>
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
  ['등록', '/api/v1/dashboard', 201, task, { dataNm: '업무', statCd: 'ready' }],
  ['수정', '/api/v1/dashboard/42/update', 200, task, { amt: 0 }],
  ['삭제', '/api/v1/dashboard/42/delete', 200, { dataNo: 42 }, undefined],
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
        status === 204 ? Response.json({}) : Response.json({ ...payload, result: { dataNo: 41 } }, { status }),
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
  async (dataNo) => {
    const context = createRouteContext();
    const result = { ...task, dataNo, tagJson: dataNo === 1 ? '한글' : ['태그', '+'], regDt: '2026-12-16' };
    const transport = vi
      .fn<(request: Request) => Promise<Response>>()
      .mockResolvedValueOnce(Response.json({ status: true, message: '', result }))
      .mockResolvedValueOnce(Response.json({ status: true, message: '', result: { ...result, amt: 0 } }))
      .mockResolvedValueOnce(Response.json({ status: true, message: '', result: { dataNo } }))
      .mockResolvedValueOnce(Response.json({ status: true, message: '', result: { ...result, dataNo: 3 - dataNo } }))
      .mockResolvedValueOnce(Response.json({ status: true, message: '', result: { id: dataNo } }));
    context.apiClient = transport;
    await Api.loadData(context, GET_TASK, { path: { dataNo } });
    expect(context.queryClient.getQueryData(queryKey(GET_TASK, { path: { dataNo } }))).toMatchObject({ result });
    const expose = vi.fn<(write: () => Promise<unknown>) => void>();
    renderHarness(<WriteHarness dataNo={dataNo} expose={expose} />, context);
    for (const label of ['수정', '삭제'])
      act(() =>
        Array.from(container.querySelectorAll('button'))
          .find((button) => button.textContent === label)
          ?.click(),
      );
    const [[update], [remove]] = expose.mock.calls;
    await act(async () => {
      expect(await update()).toMatchObject({ result: { ...result, amt: 0 } });
      await remove();
    });
    const url = `http://bff.invalid/api/bff/api/v1/dashboard/${dataNo}`;
    expect(transport.mock.calls.map(([request]) => [request.method, request.url])).toEqual([
      ['GET', url],
      ['POST', `${url}/update`],
      ['POST', `${url}/delete`],
    ]);
    const [[detail], [changed], [deleted]] = transport.mock.calls;
    expect(detail.body).toBeNull();
    expect(await changed.json()).toEqual({ amt: 0 });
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
}

/** @description 타입 경계를 우회한 입력도 실제 업무 뮤테이션과 전송을 거쳐 관찰 */
const TaskInputHarness = ({ expose }: { expose: (writes: TaskWrites) => void }) => {
  const create = Api.usePost(CREATE_TASK);
  const update = Api.usePost(UPDATE_TASK);
  return (
    <button type="button" onClick={() => expose({ create, update })}>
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
  const body = { dataNm: '업무', statCd: 'ready', tagJson: '태그' };
  const patches = [{ amt: null }, { dataDesc: '' }, { tagJson: [] }];
  await act(async () => {
    await create.mutateAsync({ headers, body: { ...body, dataNo: 99 } } as never);
    for (const patch of patches)
      await update.mutateAsync({ path: { dataNo: 42 }, headers, body: { ...patch, dataNo: 99 } } as never);
  });
  const url = 'http://bff.invalid/api/bff/api/v1/dashboard';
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

test('rejects missing or fractional update targets and retired task fields before transport', async () => {
  const context = createRouteContext();
  context.apiClient = vi.fn();
  const { create, update } = getTaskWrites(context);
  const body = { dataNm: '업무', statCd: 'ready' };
  await expect(update.mutateAsync({ body } as never)).rejects.toThrow();
  await expect(update.mutateAsync({ path: { dataNo: 1.5 }, body })).rejects.toThrow('Invalid task ID');
  for (const field of ['title', 'description', 'status', 'amount', 'tags']) {
    const input = { body: { ...body, [field]: 'old' } };
    await expect(create.mutateAsync(input as never)).rejects.toThrow('Invalid task fields');
    await expect(update.mutateAsync({ ...input, path: { dataNo: 42 } } as never)).rejects.toThrow(
      'Invalid task fields',
    );
  }
  expect(context.apiClient).not.toHaveBeenCalled();
});

test('leaves incomplete create bodies to server validation when callers bypass the type contract', async () => {
  const context = createRouteContext();
  const transport = vi.fn<(request: Request) => Promise<Response>>(async () =>
    Response.json({ status: false, code: 'DASH_422', message: '입력 오류' }, { status: 422 }),
  );
  context.apiClient = transport;
  const { create } = getTaskWrites(context);
  const bodies = [{ dataNm: '업무' }, { statCd: 'ready' }];
  await act(async () => {
    for (const body of bodies)
      await expect(create.mutateAsync({ body } as never)).rejects.toMatchObject({ httpStatus: 422 });
  });
  expect(await Promise.all(transport.mock.calls.map(([request]) => request.json()))).toEqual(bodies);
});

test('rejects invalid dashboard targets, unresolved templates and obsolete filters before transport', async () => {
  const context = createRouteContext();
  context.apiClient = vi.fn();
  const signal = new AbortController().signal;
  for (const path of [
    {},
    { dataId: 1 },
    { dataNo: 2, dataId: 1 },
    ...[0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1, true, '1'].map((dataNo) => ({ dataNo })),
  ]) {
    await expect(Api.loadData(context, GET_TASK, { path } as never)).rejects.toThrow();
    for (const operation of [GET_TASK, UPDATE_TASK, DELETE_TASK])
      await expect(sendRequest(context, operation, { path } as never, signal)).rejects.toThrow();
  }
  for (const operation of [GET_TASK, UPDATE_TASK, DELETE_TASK]) {
    await expect(sendRequest(context, operation, {}, signal)).rejects.toThrow();
    for (const replacement of ['{dataId}', '{dataNo}/{dataNo}', '2', '2/{dataNo}', '']) {
      const path = operation.path.replace('{dataNo}', replacement);
      await expect(sendRequest(context, { ...operation, path }, { path: { dataNo: 1 } }, signal)).rejects.toThrow();
    }
  }
  for (const query of [
    { status: 'ready' },
    { status: 'ready', statCd: 'done' },
    { sort: 'title_asc' },
    { sort: 'title_desc' },
  ])
    await expect(Api.loadData(context, LIST_TASKS, { query } as never)).rejects.toThrow();
  expect(context.apiClient).not.toHaveBeenCalled();
  expect(context.queryClient.getQueryCache().getAll()).toHaveLength(0);
});

test.each(['asc', 'desc'])(
  'rejects retired or mismatched dashboard %s payloads before caching and on both SSR boundaries',
  async (direction) => {
    const server = getRouter();
    const context = server.options.context;
    const { queryClient } = context;
    const sort = `data_nm_${direction}`;
    const query = { sort, statCd: 'ready' };
    const meta = { ...listPayload.result.listMetaObj, ...query, totalCount: 1 };
    const valid = { ...listPayload, count: 1, result: { dataTemplateList: [task], listMetaObj: meta } };
    const invalid = [
      { ...valid.result, listMetaObj: { ...meta, sort: `title_${direction}` } },
      { ...valid.result, listMetaObj: { ...meta, sort: 'amt_asc' } },
      { ...valid.result, listMetaObj: { ...meta, statCd: 'done' } },
      { ...valid.result, listMetaObj: { ...meta, statCd: undefined, status: 'ready' } },
      { ...valid.result, listMetaObj: { ...meta, status: 'ready' } },
      { ...valid.result, dataTemplateList: [{ ...task, id: 42 }] },
      { ...valid.result, dataTemplateList: [{ ...task, statCd: undefined, status: 'ready' }] },
      { ...valid.result, dataTemplateList: [{ ...task, amt: '0' }] },
      { ...valid.result, dataTemplateList: [{ ...task, tagJson: ['태그', 1] }] },
      { ...valid.result, dataTemplateList: [{ ...task, regDt: undefined }] },
    ];
    const key = queryKey(LIST_TASKS, { query });
    for (const result of invalid) {
      context.apiClient = async () => Response.json({ ...valid, result });
      await expect(Api.loadData(context, LIST_TASKS, { query })).rejects.toThrow();
      expect(queryClient.getQueryData(key)).toBeUndefined();
    }
    const oldStats = {
      ...stats,
      result: { ...stats.result, statusSummaryList: [{ status: 'ready', count: 4, amountSum: 0 }] },
    };
    context.apiClient = async () => Response.json(oldStats);
    await expect(Api.loadData(context, GET_STATS)).rejects.toThrow();
    const malformed = [
      { query: { status: 'ready' }, payload: listPayload },
      { query: { status: 'done', statCd: 'ready' }, payload: listPayload },
      { query: { sort: `title_${direction}` }, payload: listPayload },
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

test.each(['data_nm_asc', 'data_nm_desc', 'reg_dt_asc', 'reg_dt_desc', 'amt_asc', 'amt_desc', 'unsupported_asc'])(
  'sends an explicit API sort=%s independently of the task-list screen URL',
  async (sort) => {
    const context = createRouteContext();
    const query = { statCd: 'ready', sort };
    const listMetaObj = {
      ...listPayload.result.listMetaObj,
      statCd: 'ready',
      sort: sort === 'unsupported_asc' ? 'reg_dt_desc' : sort,
    };
    const payload = { ...listPayload, result: { ...listPayload.result, listMetaObj } };
    const transport = vi.fn<(request: Request) => Promise<Response>>().mockResolvedValueOnce(Response.json(payload));
    context.apiClient = transport;
    await Api.loadData(context, LIST_TASKS, { query });
    expect(transport).toHaveBeenCalledOnce();
    expect(transport.mock.calls[0][0].url).toBe(
      `http://bff.invalid/api/bff/api/v1/dashboard?statCd=ready&sort=${sort}`,
    );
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
    .mockResolvedValueOnce(Response.json({ ...stats, result: { ...stats.result, statusSummaryList: [null] } }))
    .mockResolvedValueOnce(Response.json({ ...listPayload, result: { ...listPayload.result, dataTemplateList: [{}] } }))
    .mockResolvedValueOnce(Response.json({ status: true, message: '다른 업무', result: { ...task, dataNo: 41 } }))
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
    () => Api.loadData(context, GET_TASK, { path: { dataNo: 42 } }),
    () => Api.loadData(context, GET_PROFILE),
  ];
  for (const read of reads) await read();
  expect(
    transport.mock.calls.map(([request]) => [request.method, new URL(request.url).pathname, request.body]),
  ).toEqual([
    ['GET', '/api/bff/auth/session', null],
    ['GET', '/api/bff/api/v1/dashboard/stats', null],
    ['GET', '/api/bff/api/v1/dashboard', null],
    ['GET', '/api/bff/api/v1/dashboard/42', null],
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
  cache.setQueryData(queryKey(GET_TASK, { path: { dataNo: 42 } }), { result: task, private: 'never-send' });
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
      return Response.json({ status: false, message: '이전 계정', code: 'DASH_429' }, { status: 429 });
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
  const list = Api.useGet(LIST_TASKS, { query: { q: '한 글 & +', statCd: undefined, page: 2 } });
  const filtered = Api.useGet(LIST_TASKS, { query: { statCd: 'ready' } });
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
  const args = { page: 2, q: '한 글 & +', statCd: undefined };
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
  const otherKey = queryKey(LIST_TASKS, { query: { statCd: 'ready' } });
  const detailKey = queryKey(GET_TASK, { path: { dataNo: 42 } });
  const secondDetail = queryKey(GET_TASK, { path: { dataNo: 43 } });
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
    result: { ...listPayload.result, listMetaObj: { ...listPayload.result.listMetaObj, statCd: 'ready' } },
  });
  cache.setQueryData(queryKey(GET_STATS), stats);
  cache.setQueryData(queryKey(GET_SESSION), true);
  cache.setQueryData(queryKey(GET_PROFILE), { status: true, message: '내 정보', result: profile });
  cache.setQueryData(dashboardIssueKeyList, { code: 'BFF_503', message: '오류 안내', detail: 'internal-only' });
  cache.setQueryData(detailKey, task);
  cache.setQueryData(secondDetail, { ...task, dataNo: 43 });
  const serialized = JSON.stringify(await server.options.dehydrate?.());
  expect(serialized).not.toContain('internal-only');
  await browser.options.hydrate?.(JSON.parse(serialized));
  const restored = browser.options.context;
  restored.apiClient = vi.fn();
  expect(restored.queryClient.getQueryData(detailKey)).toBeUndefined();
  expect(restored.queryClient.getQueryData(otherKey)).toMatchObject({ message: '두 번째' });
  expect(restored.queryClient.getQueryData(dashboardIssueKeyList)).toMatchObject({ code: 'BFF_503' });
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
