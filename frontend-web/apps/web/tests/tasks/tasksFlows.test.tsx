// @vitest-environment happy-dom
/**
 * 파일명: tests/tasks/tasksFlows.test.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 업무 필터 초안 보존, 생성·수정·삭제와 마지막 페이지 복구 검증
 */

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, type Mock, test, vi } from 'vitest';
import { TaskEditor } from '../../src/features/tasks/TaskEditor';
import { TaskUpdateEditor } from '../../src/features/tasks/TaskUpdateEditor';
import type { ApiRouteContext } from '../../src/lib/api/client';
import {
  getDataTemplateDetailApiV1DashboardDataIdGetQueryKey,
  listDataTemplatesApiV1DashboardGetQueryKey,
} from '../../src/lib/api/generated/@tanstack/react-query.gen';
import { createClient } from '../../src/lib/api/generated/client';
import type { DashboardListResponse } from '../../src/lib/api/generated/types.gen';
import { createIdentityChanges } from '../../src/lib/auth/session';
import { createNotificationStore } from '../../src/lib/ui/notificationStore';
import { TasksView } from '../../src/routes/_protected/dashboard/tasks/-view';

const routerState = vi.hoisted(() => ({ context: undefined as unknown }));

vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useRouter: () => ({ options: { context: routerState.context } }),
}));

const taskTitle = '한글 업무';
const firstPagePayload: DashboardListResponse = {
  status: true,
  message: '',
  count: 1,
  result: {
    dataTemplateList: [
      { id: 1, title: taskTitle, description: '', status: 'ready', amount: 0, tags: [], createdAt: null },
    ],
    listMetaObj: { page: 1, size: 5, sort: 'reg_dt_desc', q: '', status: '', totalCount: 6 },
  },
};
const lastPagePayload: DashboardListResponse = {
  ...firstPagePayload,
  result: { ...firstPagePayload.result, listMetaObj: { ...firstPagePayload.result.listMetaObj, page: 2 } },
};
const emptyPayload: DashboardListResponse = {
  status: true,
  message: '',
  count: 0,
  result: {
    dataTemplateList: [],
    listMetaObj: { page: 1, size: 5, sort: 'reg_dt_desc', q: '', status: '', totalCount: 5 },
  },
};
const detailPayload = {
  status: true as const,
  message: '',
  result: {
    id: 1,
    title: taskTitle,
    description: '',
    status: 'ready' as const,
    amount: 0,
    tags: [],
    createdAt: null,
  },
};

/** 전송 대역이 읽는 요청 값 */
interface CapturedRequest {
  /** 요청 경로 */
  path: string;
  /** 직렬화된 본문 */
  body: string;
  /** 멱등성 키 */
  idempotencyKey: string | null;
}

/** 지연 응답 계약 */
interface ResponseDeferred {
  /** 대기 응답 약속 */
  promise: Promise<Response>;
  /** 응답 확정 */
  resolve: (response: Response) => void;
}

let container: HTMLDivElement;
let root: Root;
let fetchMock: Mock<typeof fetch>;
let capturedRequestList: CapturedRequest[];

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  fetchMock = vi.fn<typeof fetch>();
  capturedRequestList = [];
  vi.stubGlobal('fetch', fetchMock);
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

/**
 * @description 수동 완료 응답 약속 생성
 * @returns 대기 약속과 확정 함수
 * @throws 없음
 */
const createResponseDeferred = (): ResponseDeferred => {
  let resolveResponse: (response: Response) => void = () => undefined;
  const promise = new Promise<Response>((resolve) => {
    resolveResponse = resolve;
  });
  return { promise, resolve: resolveResponse };
};

/**
 * @description 라우터 문맥과 기본 조회 키를 공유하는 테스트 문맥 구성
 * @returns 읽기·쓰기 파사드가 공유할 문맥
 * @throws 없음
 */
const createTaskContext = (): ApiRouteContext => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } },
  });
  const notificationStore = createNotificationStore();
  const context: ApiRouteContext = {
    apiClient: createClient({
      baseUrl: 'http://test.invalid/api/bff',
      fetch: async (request) => fetchMock(request),
    }),
    identityChanges: createIdentityChanges(queryClient, notificationStore),
    queryClient,
    notificationStore,
  };
  routerState.context = context;
  return context;
};

/**
 * @description 할당된 클라이언트 문맥으로 요소 렌더링
 * @param element - 렌더링할 화면 요소
 * @param context - 요청별 캐시·클라이언트 문맥
 * @returns 없음
 * @throws 없음
 */
const renderView = (element: ReactNode, context: ApiRouteContext): void => {
  routerState.context = context;
  act(() => root.render(<QueryClientProvider client={context.queryClient}>{element}</QueryClientProvider>));
};

/**
 * @description 제어 입력에 새 문자열 값 전달
 * @param control - 대상 입력
 * @param nextValue - 새 문자열 값
 * @returns 없음
 * @throws 없음
 */
const changeValue = (control: HTMLInputElement, nextValue: string): void => {
  act(() => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(control), 'value')?.set?.call(control, nextValue);
    control.dispatchEvent(new InputEvent('input', { bubbles: true, data: nextValue }));
  });
};

/**
 * @description 조건과 일치하는 렌더링 버튼 조회
 * @param matcher - 버튼 판정 함수
 * @returns 일치하는 버튼
 * @throws 없음
 */
const findButton = (matcher: (button: HTMLButtonElement) => boolean): HTMLButtonElement => {
  const button = [...container.querySelectorAll('button')].find(matcher);
  if (!button) throw new Error('Missing rendered button');
  return button;
};

/**
 * @description 전송 대역이 요청 경로·본문·멱등성 키를 기록
 * @param input - 생성 SDK가 전달한 요청
 * @returns 기록된 요청 값
 * @throws 본문 읽기 실패 시 전송 예외 전파
 */
const captureRequest = async (input: RequestInfo | URL): Promise<CapturedRequest> => {
  const request = input instanceof Request ? input : new Request(input, { method: 'GET' });
  const requestBody = request.method === 'GET' ? '' : await request.clone().text();
  const captured = {
    path: new URL(request.url).pathname,
    body: requestBody,
    idempotencyKey: request.headers.get('idempotency-key'),
  };
  capturedRequestList.push(captured);
  return captured;
};

test('keeps the submitted filter draft across page-only navigation', () => {
  const context = createTaskContext();
  const onSearch = vi.fn<
    (nextSearch: { q?: string; status?: string; page?: number; pageSize?: number }) => Promise<void>
  >(async () => {});
  context.queryClient.setQueryData(
    listDataTemplatesApiV1DashboardGetQueryKey({ client: context.apiClient, query: { page: 1, size: 5 } }),
    firstPagePayload,
  );
  context.queryClient.setQueryData(
    listDataTemplatesApiV1DashboardGetQueryKey({ client: context.apiClient, query: { page: 2, size: 5 } }),
    lastPagePayload,
  );
  renderView(<TasksView context={context} search={{ page: 1, pageSize: 5 }} onSearch={onSearch} />, context);
  const filterInput = container.querySelector<HTMLInputElement>('#task-filter');
  if (!filterInput) throw new Error('Missing task filter input');
  changeValue(filterInput, '한글');
  act(() => findButton((button) => button.textContent === '다음').click());
  expect(onSearch).toHaveBeenCalledExactlyOnceWith({ page: 2, pageSize: 5 });
  renderView(<TasksView context={context} search={{ page: 2, pageSize: 5 }} onSearch={onSearch} />, context);
  expect(filterInput.value).toBe('한글');
});

test('creates once while pending and reuses the idempotency key for the same retried body', async () => {
  const context = createTaskContext();
  const onSaved = vi.fn<(dataId: number, isNew: boolean) => void>();
  const onClose = vi.fn<() => void>();
  const firstAttempt = createResponseDeferred();
  fetchMock.mockImplementation(async (input) => {
    await captureRequest(input);
    if (capturedRequestList.length === 1) return firstAttempt.promise;
    return Response.json(
      { ...detailPayload, result: { ...detailPayload.result, id: 7, title: '새 업무' } },
      { status: 201 },
    );
  });
  renderView(<TaskEditor onClose={onClose} onSaved={onSaved} />, context);
  changeValue(container.querySelector<HTMLInputElement>('#task-title') ?? new HTMLInputElement(), '새 업무');
  const submitButton = findButton((button) => button.textContent === '업무 저장');
  act(() => submitButton.click());
  await act(async () => {
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
  });
  act(() => submitButton.click());
  expect(fetchMock).toHaveBeenCalledTimes(1);
  const closeButton = container.querySelector<HTMLButtonElement>('dialog button[aria-label="닫기"]');
  if (closeButton) act(() => closeButton.click());
  expect(onClose).not.toHaveBeenCalled();
  firstAttempt.resolve(
    Response.json({ ...detailPayload, result: { ...detailPayload.result, id: 7, title: '새 업무' } }, { status: 201 }),
  );
  await act(async () => {
    await vi.waitFor(() => expect(onSaved).toHaveBeenCalledExactlyOnceWith(7, true));
  });
  expect(capturedRequestList[0].idempotencyKey).toMatch(/^[\da-f-]{36}$/);
  act(() => submitButton.click());
  await act(async () => {
    await vi.waitFor(() => expect(capturedRequestList).toHaveLength(2));
  });
  expect(capturedRequestList[1].idempotencyKey).toBe(capturedRequestList[0].idempotencyKey);
  changeValue(container.querySelector<HTMLInputElement>('#task-title') ?? new HTMLInputElement(), '다른 업무');
  act(() => submitButton.click());
  await act(async () => {
    await vi.waitFor(() => expect(capturedRequestList).toHaveLength(3));
  });
  expect(capturedRequestList[2].idempotencyKey).not.toBe(capturedRequestList[0].idempotencyKey);
});

test('updates the selected task through the split editor contract', async () => {
  const context = createTaskContext();
  const onSaved = vi.fn<(dataId: number, isNew: boolean) => void>();
  const onClose = vi.fn<() => void>();
  context.queryClient.setQueryData(
    getDataTemplateDetailApiV1DashboardDataIdGetQueryKey({ client: context.apiClient, path: { dataId: 1 } }),
    detailPayload,
  );
  fetchMock.mockImplementation(async (input) => {
    await captureRequest(input);
    return Response.json({ ...detailPayload, result: { ...detailPayload.result, title: '수정된 업무' } });
  });
  renderView(<TaskUpdateEditor dataId={1} onClose={onClose} onSaved={onSaved} />, context);
  changeValue(container.querySelector<HTMLInputElement>('#task-title') ?? new HTMLInputElement(), '수정된 업무');
  act(() => findButton((button) => button.textContent === '업무 저장').click());
  await act(async () => {
    await vi.waitFor(() => expect(onSaved).toHaveBeenCalledExactlyOnceWith(1, false));
  });
  expect(JSON.parse(capturedRequestList[0].body)).toMatchObject({ title: '수정된 업무', status: 'ready' });
});

test('deletes from the last page, invalidation recovers to the previous page and restores focus', async () => {
  const context = createTaskContext();
  const onSearch = vi.fn<
    (nextSearch: { q?: string; status?: string; page?: number; pageSize?: number }) => Promise<void>
  >(async () => {});
  context.queryClient.setQueryData(
    listDataTemplatesApiV1DashboardGetQueryKey({ client: context.apiClient, query: { page: 2, size: 5 } }),
    lastPagePayload,
  );
  fetchMock.mockImplementation(async (input) => {
    const captured = await captureRequest(input);
    if (captured.path.endsWith('/delete')) return Response.json({ status: true, message: '', result: { id: 1 } });
    return Response.json(emptyPayload);
  });
  renderView(<TasksView context={context} search={{ page: 2, pageSize: 5 }} onSearch={onSearch} />, context);
  const newTaskButton = findButton((button) => button.id === 'new-task');
  newTaskButton.removeAttribute('id');
  const deleteButton = findButton((button) => button.getAttribute('aria-label')?.endsWith('삭제') ?? false);
  act(() => deleteButton.click());
  const confirmButton = findButton((button) => button.textContent === '업무 삭제 확인');
  act(() => confirmButton.click());
  await act(async () => {
    await vi.waitFor(() => expect(onSearch).toHaveBeenCalledExactlyOnceWith({ page: 1, pageSize: 5 }));
  });
  expect(document.activeElement).toBe(newTaskButton);
});
