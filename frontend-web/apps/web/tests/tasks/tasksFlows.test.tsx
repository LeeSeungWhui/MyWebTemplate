// @vitest-environment happy-dom
/**
 * 파일명: tests/tasks/tasksFlows.test.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 업무 필터 초안 보존, 생성·수정·삭제와 범위 초과 쪽 판정 검증
 */

import { ValidationHost } from '@myweb/ui/form/ValidationHost';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, type Mock, test, vi } from 'vitest';
import type { TaskList } from '../../src/features/tasks/acceptTasks.ts';
import { TaskEditor } from '../../src/features/tasks/TaskEditor.tsx';
import { TaskUpdateEditor } from '../../src/features/tasks/TaskUpdateEditor.tsx';
import { GET_STATS, GET_TASK, LIST_TASKS } from '../../src/features/tasks/taskOperations.ts';
import type { TaskFilterValues } from '../../src/features/tasks/useFilterForm.ts';
import type { ApiRouteContext } from '../../src/lib/api/client.ts';
import { queryKey } from '../../src/lib/api/queryKey.ts';
import { createIdentityChanges } from '../../src/lib/auth/session.ts';
import { createNotificationStore } from '../../src/lib/ui/notificationStore.ts';
import { getRouter } from '../../src/router.tsx';
import { loadTasks, taskSearchSchema } from '../../src/routes/_protected/dashboard/tasks/-loader.ts';
import { TasksView } from '../../src/routes/_protected/dashboard/tasks/-view.tsx';

const routerState = vi.hoisted(() => ({ context: undefined as unknown }));

vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useRouter: () => ({ options: { context: routerState.context } }),
  // The view asks for a move by rendering this element; the real move is covered with the real router.
  Navigate: (move: object) => <output data-move={JSON.stringify(move)} />,
}));

const taskTitle = '한글 업무';
const firstPagePayload: TaskList = {
  status: true,
  message: '',
  result: {
    taskList: [
      {
        taskId: 1,
        taskNm: taskTitle,
        taskDesc: '',
        taskSt: 'ready',
        taskAmt: '0',
        tagJson: [],
        insertDt: '2026-12-24T14:30:00.000+00:00',
        updateDt: '2026-12-24T14:30:00.000+00:00',
      },
    ],
    listMetaObj: { page: 1, size: 5, sort: 'insert_dt_desc', q: '', taskSt: '', totalCount: 6 },
  },
};
const lastPagePayload: TaskList = {
  ...firstPagePayload,
  result: { ...firstPagePayload.result, listMetaObj: { ...firstPagePayload.result.listMetaObj, page: 2 } },
};
const emptyPayload: TaskList = {
  status: true,
  message: '',
  result: {
    taskList: [],
    listMetaObj: { page: 2, size: 5, sort: 'insert_dt_desc', q: '', taskSt: '', totalCount: 5 },
  },
};
const detailPayload = {
  status: true as const,
  message: '',
  result: {
    taskId: 1,
    taskNm: taskTitle,
    taskDesc: '',
    taskSt: 'ready' as const,
    taskAmt: '0',
    tagJson: [],
    insertDt: '2026-12-24T14:30:00.000+00:00',
    updateDt: '2026-12-24T14:30:00.000+00:00',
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
    apiClient: fetchMock,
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
const changeValue = (control: HTMLInputElement | HTMLTextAreaElement, nextValue: string): void => {
  act(() => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(control), 'value')?.set?.call(control, nextValue);
    control.dispatchEvent(new InputEvent('input', { bubbles: true, data: nextValue }));
  });
};

/**
 * @description 허용되지 않은 업무 상태 선택 값을 추가하고 선택
 * @returns 없음
 * @throws 없음
 */
const chooseArchivedStatus = (): void => {
  const status = container.querySelector<HTMLSelectElement>('#task-status');
  if (!status) throw new Error('Missing task status');
  act(() => {
    const archivedOption = document.createElement('option');
    archivedOption.value = 'archived';
    archivedOption.textContent = '보관';
    status.append(archivedOption);
    status.value = 'archived';
    status.dispatchEvent(new Event('change', { bubbles: true }));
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
 * @param input - API 파사드가 전달한 요청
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

/**
 * @description 화면이 요청한 쪽 교체 조회
 * @returns 이동 요청. 없으면 null
 * @throws 없음
 */
const readMove = (): unknown =>
  JSON.parse(container.querySelector<HTMLElement>('output[data-move]')?.dataset.move ?? 'null');

test.each([
  'task_nm_asc',
  'task_nm_desc',
  'insert_dt_asc',
  'insert_dt_desc',
  'task_amt_asc',
  'task_amt_desc',
  'unsupported_asc',
])(
  'ignores unknown URL conditions and sort=%s on preload, first render, paging and filter submission',
  async (sort) => {
    const context = createTaskContext();
    const search = taskSearchSchema.parse({
      q: ' 한 글 + & ',
      taskSt: 'ready',
      page: 1,
      pageSize: 5,
      sort,
      status: 'done',
    });
    const onSearch = vi.fn(async () => {});
    const payload = {
      ...firstPagePayload,
      result: {
        ...firstPagePayload.result,
        listMetaObj: { ...firstPagePayload.result.listMetaObj, q: '한 글 + &', taskSt: 'ready' },
      },
    };
    fetchMock.mockResolvedValueOnce(Response.json(payload));
    await loadTasks({ context, deps: search });
    renderView(<TasksView context={context} search={search} onSearch={onSearch} />, context);
    expect(container.textContent).toContain(taskTitle);
    expect(fetchMock).toHaveBeenCalledOnce();
    const request = fetchMock.mock.calls[0][0];
    if (!(request instanceof Request)) throw new Error('Missing API request');
    expect(Object.fromEntries(new URL(request.url).searchParams)).toEqual({
      q: '한 글 + &',
      taskSt: 'ready',
      page: '1',
      size: '5',
    });
    expect(
      context.queryClient.getQueryData(
        queryKey(LIST_TASKS, { query: { q: '한 글 + &', taskSt: 'ready', page: 1, size: 5 } }),
      ),
    ).toEqual(payload);
    act(() => findButton((button) => button.textContent === '다음').click());
    await act(async () => findButton((button) => button.textContent === '필터 적용').click());
    expect(onSearch.mock.calls).toStrictEqual([
      [{ q: '한 글 + &', taskSt: 'ready', page: 2, pageSize: 5 }],
      [{ q: '한 글 + &', taskSt: 'ready', page: 1, pageSize: 5 }],
    ]);
  },
);

test.each([
  [1, 1, '1', '1'],
  [100_000, 50, '100000', '50'],
  [100_001, 51, null, null],
  [0, -1, null, null],
  [1.5, 2.5, null, null],
  [' 1 ', ' 5 ', null, null],
  ['1.0', '5.0', null, null],
] as const)(
  'keeps Web pagination rules for page=%j pageSize=%j',
  async (page, pageSize, expectedPage, expectedSize) => {
    const context = createTaskContext();
    const listMetaObj = { ...firstPagePayload.result.listMetaObj, totalCount: 5_000_000 };
    fetchMock.mockResolvedValueOnce(
      Response.json({ ...firstPagePayload, result: { ...firstPagePayload.result, listMetaObj } }),
    );
    await loadTasks({ context, deps: taskSearchSchema.parse({ page, pageSize }) });
    const request = fetchMock.mock.calls[0][0];
    if (!(request instanceof Request)) throw new Error('Missing API request');
    const params = new URL(request.url).searchParams;
    expect(params.get('page')).toBe(expectedPage);
    expect(params.get('size')).toBe(expectedSize);
    expect(params.has('pageSize')).toBe(false);
  },
);

test('late results from the first search cannot replace the new list or a Korean input draft', async () => {
  const context = createTaskContext();
  const previous = createResponseDeferred();
  const latest = createResponseDeferred();
  fetchMock.mockReturnValueOnce(previous.promise).mockReturnValueOnce(latest.promise);
  // The router settles a move only after the moved screen is drawn.
  const move = createResponseDeferred();
  const onSearch = vi.fn(async () => void (await move.promise));
  renderView(<TasksView context={context} search={{ q: '이전' }} onSearch={onSearch} />, context);
  const keyword = container.querySelector<HTMLInputElement>('#task-filter');
  if (!keyword) throw new Error('Missing search');
  changeValue(keyword, '편집 중');
  const enter = new KeyboardEvent('keydown', {
    key: 'Enter',
    code: 'Enter',
    keyCode: 229,
    isComposing: true,
    bubbles: true,
    cancelable: true,
  });
  act(() => keyword.dispatchEvent(enter));
  expect(enter.defaultPrevented).toBe(true);
  expect(onSearch).not.toHaveBeenCalled();
  changeValue(keyword, '한글');
  await act(async () => findButton((button) => button.textContent === '필터 적용').click());
  const submitted = { q: '한글', taskSt: undefined, page: 1, pageSize: 20 };
  expect(onSearch.mock.calls).toEqual([[submitted]]);
  changeValue(keyword, '편집 중');
  renderView(<TasksView context={context} search={submitted} onSearch={onSearch} />, context);
  await act(async () => move.resolve(new Response()));
  await act(async () => {
    latest.resolve(
      Response.json({
        ...firstPagePayload,
        result: { ...firstPagePayload.result, listMetaObj: { ...firstPagePayload.result.listMetaObj, q: '한글' } },
      }),
    );
    await vi.waitFor(() => expect(context.queryClient.isFetching()).toBe(0));
  });
  expect(container.textContent).toContain(taskTitle);
  await act(async () => {
    previous.resolve(
      Response.json({
        ...emptyPayload,
        result: { ...emptyPayload.result, listMetaObj: { ...emptyPayload.result.listMetaObj, q: '이전' } },
      }),
    );
    await previous.promise;
  });
  expect(container.textContent).toContain(taskTitle);
  expect(keyword.value).toBe('편집 중');
  expect(context.queryClient.getQueryData(queryKey(LIST_TASKS, { query: { q: '이전' } }))).toBeUndefined();
  expect(context.notificationStore.getState().notificationList).toHaveLength(0);
  expect(keyword.isConnected).toBe(true);
  expect(onSearch).toHaveBeenCalledOnce();
});

test('keeps the submitted filter draft across page-only navigation', () => {
  const context = createTaskContext();
  const onSearch = vi.fn<
    (nextSearch: { q?: string; taskSt?: string; page?: number; pageSize?: number }) => Promise<void>
  >(async () => {});
  context.queryClient.setQueryData(queryKey(LIST_TASKS, { query: { page: 1, size: 5 } }), firstPagePayload);
  context.queryClient.setQueryData(queryKey(LIST_TASKS, { query: { page: 2, size: 5 } }), lastPagePayload);
  renderView(<TasksView context={context} search={{ page: 1, pageSize: 5 }} onSearch={onSearch} />, context);
  const filterInput = container.querySelector<HTMLInputElement>('#task-filter');
  if (!filterInput) throw new Error('Missing task filter input');
  changeValue(filterInput, '한글');
  act(() => findButton((button) => button.textContent === '다음').click());
  expect(onSearch).toHaveBeenCalledExactlyOnceWith({ page: 2, pageSize: 5 });
  renderView(<TasksView context={context} search={{ page: 2, pageSize: 5 }} onSearch={onSearch} />, context);
  expect(filterInput.value).toBe('한글');
});

test.each(['abc%1F', '%1Cabc%1C', '%1Dabc%1D', '%1Eabc%1E', '%1Fabc%1F', '%C2%85abc%C2%85'])(
  'normalizes q=%s on direct overrun before fetching and replacing the URL',
  async (keyword) => {
    const params = new URLSearchParams(`q=${keyword}&page=99`);
    const search = taskSearchSchema.parse({ q: params.get('q'), page: Number(params.get('page')) });
    const context = createTaskContext();
    fetchMock.mockImplementationOnce(async (input) => {
      if (!(input instanceof Request)) throw new Error('Expected API request');
      const query = new URL(input.url).searchParams;
      expect(query.get('q')).toBe('abc');
      expect(query.get('page')).toBe('99');
      return Response.json({
        ...emptyPayload,
        result: {
          taskList: [],
          listMetaObj: { ...emptyPayload.result.listMetaObj, page: 99, q: 'abc', totalCount: 0 },
        },
      });
    });
    await expect(loadTasks({ context, deps: search })).rejects.toMatchObject({
      status: 307,
      options: { to: '/dashboard/tasks', search: { q: 'abc', page: 1 }, replace: true },
    });
  },
);

test('clears applied empty filters and the draft only on request, retaining the applied page size', async () => {
  const context = createTaskContext();
  const move = createResponseDeferred();
  const onSearch = vi.fn(async () => void (await move.promise));
  const search = { q: '없음', taskSt: 'ready' as const, page: 1, pageSize: 5 };
  for (const filters of [
    { q: search.q, taskSt: search.taskSt },
    { q: '', taskSt: '' },
  ]) {
    context.queryClient.setQueryData(
      queryKey(LIST_TASKS, {
        query: { q: filters.q || undefined, taskSt: filters.taskSt || undefined, page: 1, size: 5 },
      }),
      {
        ...emptyPayload,
        result: {
          taskList: [],
          listMetaObj: { ...emptyPayload.result.listMetaObj, ...filters, page: 1, totalCount: 0 },
        },
      },
    );
  }
  renderView(<TasksView context={context} search={search} onSearch={onSearch} />, context);
  const keyword = container.querySelector<HTMLInputElement>('#task-filter');
  const status = container.querySelector<HTMLSelectElement>('#task-filter-status');
  if (!keyword || !status) throw new Error('Missing filter');
  changeValue(keyword, '입력 중');
  expect(keyword.value).toBe('입력 중');
  expect(container.textContent).toContain('조건에 맞는 업무가 없습니다.');
  expect(container.textContent).toContain('검색어: 없음');
  expect(container.textContent).toContain('상태: 준비');
  expect(status.value).toBe('ready');
  expect(onSearch).not.toHaveBeenCalled();
  act(() => findButton((button) => button.textContent === '필터 초기화').click());
  expect(onSearch).toHaveBeenCalledExactlyOnceWith({ page: 1, pageSize: 5 });
  // The cleared form is reopened at once, before the URL arrives, so the next keystroke is never lost.
  const cleared = container.querySelector<HTMLInputElement>('#task-filter');
  if (!cleared) throw new Error('Missing cleared filter');
  expect(cleared.value).toBe('');
  expect(document.activeElement).toBe(cleared);
  renderView(<TasksView context={context} search={{ page: 1, pageSize: 5 }} onSearch={onSearch} />, context);
  await act(async () => move.resolve(new Response()));
  expect(container.querySelector('#task-filter')).toBe(cleared);
  expect(document.activeElement).toBe(cleared);
  expect(container.textContent).toContain('등록된 업무가 없습니다.');
  expect(container.textContent).not.toContain('검색어: 없음');
  expect(container.querySelector<HTMLSelectElement>('#task-filter-status')?.value).toBe('');
  expect(container.querySelector<HTMLSelectElement>('#task-filter-size')?.value).toBe('5');
  expect(container.textContent).not.toContain('필터 초기화');
  expect(onSearch).toHaveBeenCalledTimes(1);
});

test('creates once while pending and reuses the idempotency key for the same retried body', async () => {
  const context = createTaskContext();
  const onSaved = vi.fn<(taskId: number, isNew: boolean) => void>();
  const onClose = vi.fn<() => void>();
  const firstAttempt = createResponseDeferred();
  fetchMock.mockImplementation(async (input) => {
    await captureRequest(input);
    if (capturedRequestList.length === 1) return firstAttempt.promise;
    return Response.json(
      { ...detailPayload, result: { ...detailPayload.result, taskId: 7, taskNm: '새 업무' } },
      { status: 201 },
    );
  });
  renderView(<TaskEditor context={context} onClose={onClose} onSaved={onSaved} />, context);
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
    Response.json(
      { ...detailPayload, result: { ...detailPayload.result, taskId: 7, taskNm: '새 업무' } },
      { status: 201 },
    ),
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

test.each([429, 503])('keeps the draft and retry key and shows only one failure notice on %i', async (status) => {
  const context = getRouter().options.context;
  context.apiClient = fetchMock;
  const onSaved = vi.fn();
  const message = '잠시 후 다시 시도해 주세요.';
  fetchMock.mockImplementation(async (input) => {
    await captureRequest(input);
    if (capturedRequestList.length === 1)
      return Response.json(
        { status: false, code: status === 429 ? 'TASK_429' : 'BFF_503', message },
        { status, headers: { 'Retry-After': '5' } },
      );
    return Response.json(detailPayload, { status: 201 });
  });
  renderView(<TaskEditor context={context} onClose={vi.fn()} onSaved={onSaved} />, context);
  const title = container.querySelector<HTMLInputElement>('#task-title');
  if (!title) throw new Error('Missing task title');
  changeValue(title, taskTitle);
  const submit = findButton((button) => button.textContent === '업무 저장');
  await act(async () => {
    submit.click();
    await vi.waitFor(() => expect(capturedRequestList).toHaveLength(1));
  });
  expect(onSaved).not.toHaveBeenCalled();
  expect(title.value).toBe(taskTitle);
  expect(context.notificationStore.getState().notificationList).toHaveLength(0);
  const notice = container.querySelector('dialog[open] [role="alert"]')?.textContent;
  expect(notice).toBe(status === 429 ? `${message}\n5초 후 다시 시도해 주세요.` : message);
  await act(async () => {
    submit.click();
    await vi.waitFor(() => expect(onSaved).toHaveBeenCalledExactlyOnceWith(1, true));
  });
  expect(capturedRequestList[0].idempotencyKey).toMatch(/^[\da-f-]{36}$/);
  expect(capturedRequestList[1]).toEqual(capturedRequestList[0]);
});

test('updates the selected task through the split editor contract', async () => {
  const context = createTaskContext();
  const onSaved = vi.fn<(taskId: number, isNew: boolean) => void>();
  const onClose = vi.fn<() => void>();
  context.queryClient.setQueryData(queryKey(GET_TASK, { path: { taskId: 1 } }), detailPayload);
  fetchMock.mockImplementation(async (input) => {
    await captureRequest(input);
    return Response.json({ ...detailPayload, result: { ...detailPayload.result, taskNm: '수정된 업무' } });
  });
  renderView(
    <TaskUpdateEditor context={context} taskId={1} onClose={onClose} onMissing={vi.fn()} onSaved={onSaved} />,
    context,
  );
  changeValue(container.querySelector<HTMLInputElement>('#task-title') ?? new HTMLInputElement(), '수정된 업무');
  act(() => findButton((button) => button.textContent === '업무 저장').click());
  await act(async () => {
    await vi.waitFor(() => expect(onSaved).toHaveBeenCalledExactlyOnceWith(1, false));
  });
  expect(JSON.parse(capturedRequestList[0].body)).toEqual({ taskNm: '수정된 업무' });
  expect(capturedRequestList[0].idempotencyKey).toBeNull();
});

/** @description 저장된 업무로 수정 편집창을 열고 입력·저장·재조회를 조작 */
const openUpdate = (savedItem: Partial<typeof detailPayload.result>) => {
  const context = createTaskContext();
  const detailKey = queryKey(GET_TASK, { path: { taskId: 1 } });
  const onSaved = vi.fn<(taskId: number, isNew: boolean) => void>();
  const onClose = vi.fn<() => void>();
  const storeDetail = (item: Partial<typeof detailPayload.result>): void => {
    context.queryClient.setQueryData(detailKey, { ...detailPayload, result: { ...detailPayload.result, ...item } });
  };
  storeDetail(savedItem);
  fetchMock.mockImplementation(async (input) => {
    const { body } = await captureRequest(input);
    return Response.json({
      ...detailPayload,
      result: { ...detailPayload.result, ...savedItem, ...JSON.parse(body) },
    });
  });
  renderView(
    <ValidationHost>
      <TaskUpdateEditor context={context} taskId={1} onClose={onClose} onMissing={vi.fn()} onSaved={onSaved} />
    </ValidationHost>,
    context,
  );
  const field = <TElement extends HTMLElement>(selector: string): TElement => {
    const element = container.querySelector<TElement>(selector);
    if (!element) throw new Error(`Missing ${selector}`);
    return element;
  };
  return {
    detailKey,
    onClose,
    onSaved,
    queryClient: context.queryClient,
    title: field<HTMLInputElement>('#task-title'),
    description: field<HTMLTextAreaElement>('#task-description'),
    status: field<HTMLSelectElement>('#task-status'),
    amount: field<HTMLInputElement>('#task-amount'),
    /** @description 다른 기기의 변경이 편집 중에 다시 조회된 상황 */
    refetch: async (item: Partial<typeof detailPayload.result>): Promise<void> => {
      await act(async () => {
        storeDetail({ ...savedItem, ...item });
        // The query cache notifies its observers in the next timer task.
        await new Promise((resolve) => setTimeout(resolve));
      });
    },
    save: async (settled: Mock): Promise<void> => {
      await act(async () => {
        findButton((button) => button.textContent === '업무 저장').click();
        await vi.waitFor(() => expect(settled).toHaveBeenCalledOnce());
      });
    },
  };
};

// The former numeric API could store int(1e40); it has 41 digits, 11 more than an input may have.
const longAmount = '10000000000000000303786028427003666890752';

test('edits the title of a task whose stored amount is longer than any allowed input', async () => {
  const editor = openUpdate({ taskAmt: longAmount, taskDesc: '설명', taskSt: 'ready' });
  expect(editor.amount.value).toBe(longAmount);
  changeValue(editor.title, '새 제목');
  await editor.save(editor.onSaved);
  expect(capturedRequestList.map(({ body }) => JSON.parse(body))).toEqual([{ taskNm: '새 제목' }]);
  expect(editor.queryClient.getQueryData(editor.detailKey)).toMatchObject({
    result: { taskNm: '새 제목', taskAmt: longAmount, taskDesc: '설명' },
  });
});

test('sends only changed fields after normalization and clears the description with an empty string', async () => {
  const editor = openUpdate({ taskAmt: '5000', taskDesc: '설명' });
  changeValue(editor.title, `  ${taskTitle}  `);
  changeValue(editor.description, '  ');
  changeValue(editor.amount, ' 05000.10 ');
  await editor.save(editor.onSaved);
  expect(capturedRequestList.map(({ body }) => JSON.parse(body))).toEqual([{ taskDesc: '', taskAmt: '5000.1' }]);
});

test.each([
  ['nothing was edited', {}, () => {}],
  [
    'every edit was undone or only added spaces and zeros',
    { taskAmt: longAmount, taskDesc: '설명' },
    ({ title, description, amount }: ReturnType<typeof openUpdate>) => {
      changeValue(title, '다른 제목');
      changeValue(title, `${taskTitle} `);
      changeValue(description, ' 설명 ');
      changeValue(amount, '1');
      changeValue(amount, ` ${longAmount} `);
    },
  ],
  [
    'the amount is the same number written differently',
    { taskAmt: '5000' },
    ({ amount }: ReturnType<typeof openUpdate>) => changeValue(amount, '05000.00'),
  ],
])('closes the update editor without a request or success notice when %s', async (_case, savedItem, edit) => {
  const editor = openUpdate(savedItem);
  edit(editor);
  await editor.save(editor.onClose);
  expect(fetchMock).not.toHaveBeenCalled();
  expect(editor.onSaved).not.toHaveBeenCalled();
});

test('keeps changes from another device that arrive while editing', async () => {
  const editor = openUpdate({ taskDesc: '설명', taskAmt: '100' });
  await editor.refetch({ taskDesc: '먼저 도착한 설명', taskAmt: '200' });
  expect([editor.description.value, editor.amount.value]).toEqual(['먼저 도착한 설명', '200']);
  changeValue(editor.title, '새 제목');
  changeValue(editor.amount, '300');
  changeValue(editor.amount, '200');
  await editor.refetch({ taskDesc: '늦게 도착한 설명', taskAmt: '900', taskSt: 'ready' });
  expect([editor.title.value, editor.description.value, editor.amount.value]).toEqual([
    '새 제목',
    '먼저 도착한 설명',
    '200',
  ]);
  await editor.save(editor.onSaved);
  expect(capturedRequestList.map(({ body }) => JSON.parse(body))).toEqual([{ taskNm: '새 제목' }]);
});

test.each([
  [
    'after only visiting a field',
    ({ amount }: ReturnType<typeof openUpdate>) =>
      act(() => {
        amount.focus();
        amount.blur();
      }),
  ],
  [
    'after undoing an edit',
    ({ amount }: ReturnType<typeof openUpdate>) => {
      changeValue(amount, '300');
      changeValue(amount, '100');
    },
  ],
])('compares with the task as it was at the first touch %s', async (_case, touch) => {
  // Python and JavaScript trim different characters, so an untouched value can differ from its trimmed form.
  const editor = openUpdate({ taskDesc: '설명\ufeff', taskAmt: '100' });
  touch(editor);
  await editor.refetch({ taskAmt: '200' });
  changeValue(editor.amount, '300');
  changeValue(editor.amount, '100');
  changeValue(editor.title, '새 제목');
  await editor.save(editor.onSaved);
  expect(capturedRequestList.map(({ body }) => JSON.parse(body))).toEqual([{ taskNm: '새 제목' }]);
});

test('sends a field again after a failed save even when it is put back, because the server may have stored it', async () => {
  const editor = openUpdate({ taskAmt: '100' });
  fetchMock.mockImplementationOnce(async (input) => {
    await captureRequest(input);
    return Response.json({ status: false, code: 'DB_503_NOT_READY', message: '잠시 후 다시' }, { status: 503 });
  });
  changeValue(editor.amount, '200');
  await act(async () => {
    findButton((button) => button.textContent === '업무 저장').click();
    await vi.waitFor(() => expect(container.textContent).toContain('잠시 후 다시'));
  });
  changeValue(editor.amount, '100');
  await editor.save(editor.onSaved);
  expect(capturedRequestList.map(({ body }) => JSON.parse(body))).toEqual([{ taskAmt: '200' }, { taskAmt: '100' }]);
});

test.each([
  '',
  ' ',
  '5000-',
  '1e',
  '1-2',
  '.',
  '1e5',
  '+1',
  '1,000',
  '１２',
  '1'.repeat(31),
  '1'.repeat(50),
  longAmount,
])('rejects amount %j on create and update instead of saving zero', async (invalidAmount) => {
  const submitAndReadNotice = async (): Promise<string> => {
    await act(async () => {
      findButton((button) => button.textContent === '업무 저장').click();
      await vi.waitFor(() => expect(container.querySelector('[role="alertdialog"][open]')).not.toBeNull());
    });
    return container.querySelector('[role="alertdialog"][open]')?.textContent ?? '';
  };
  const updateEditor = openUpdate({ taskAmt: '100' });
  changeValue(updateEditor.amount, invalidAmount);
  expect(await submitAndReadNotice()).toContain('유효한 금액을 입력해 주세요.');
  expect(updateEditor.amount.getAttribute('aria-invalid')).toBe('true');
  act(() => root.unmount());
  root = createRoot(container);

  const context = createTaskContext();
  const onSaved = vi.fn<(taskId: number, isNew: boolean) => void>();
  renderView(
    <ValidationHost>
      <TaskEditor context={context} onClose={vi.fn()} onSaved={onSaved} />
    </ValidationHost>,
    context,
  );
  const title = container.querySelector<HTMLInputElement>('#task-title');
  const amount = container.querySelector<HTMLInputElement>('#task-amount');
  if (!title || !amount) throw new Error('Missing task fields');
  expect([amount.value, amount.type, amount.inputMode]).toEqual(['0', 'text', 'decimal']);
  changeValue(title, '새 업무');
  changeValue(amount, invalidAmount);
  expect(await submitAndReadNotice()).toContain('유효한 금액을 입력해 주세요.');
  expect(onSaved).not.toHaveBeenCalled();
  expect(fetchMock).not.toHaveBeenCalled();
});

test.each([
  ['before', false],
  ['before', true],
  ['after', false],
  ['after', true],
] as const)(
  'keeps the saved detail when an older GET_TASK lands %s an update (expanded=%s)',
  async (landing, expanded) => {
    const context = createTaskContext();
    const detailKey = queryKey(GET_TASK, { path: { taskId: 1 } });
    const savedFirst = {
      ...detailPayload,
      result: { ...detailPayload.result, taskAmt: '5', taskDesc: '첫 번째 수정' },
    };
    const savedSecond = {
      ...detailPayload,
      result: { ...detailPayload.result, taskAmt: '5', taskDesc: '두 번째 수정' },
    };
    context.queryClient.setQueryData(queryKey(LIST_TASKS, { query: { page: 1, size: 5 } }), firstPagePayload);
    context.queryClient.setQueryData(detailKey, detailPayload);
    await context.queryClient.invalidateQueries({ queryKey: detailKey, exact: true });
    const oldDetailResponse = createResponseDeferred();
    const updateResponse = createResponseDeferred();
    const listGate = createResponseDeferred();
    let detailRequestCount = 0;
    let detailFailureCount = 0;
    let listRequestCount = 0;
    let updateRequestCount = 0;
    fetchMock.mockImplementation(async (input) => {
      const request = await captureRequest(input);
      if (request.path.endsWith('/update')) {
        updateRequestCount += 1;
        if (updateRequestCount === 1) return updateResponse.promise;
        return Response.json(savedSecond);
      }
      if (request.path.endsWith('/api/v1/task/1')) {
        detailRequestCount += 1;
        if (detailRequestCount === 1) return oldDetailResponse.promise;
        detailFailureCount += 1;
        return Response.json(
          { status: false, code: 'BFF_503', message: '잠시 후 다시 시도해 주세요.' },
          { status: 503 },
        );
      }
      listRequestCount += 1;
      return listGate.promise.then(() => Response.json(firstPagePayload));
    });
    renderView(
      <TasksView context={context} search={{ page: 1, pageSize: 5 }} onSearch={vi.fn(async () => {})} />,
      context,
    );
    if (expanded) {
      act(() => findButton((button) => button.textContent === taskTitle).click());
      await act(async () => {
        await vi.waitFor(() => expect(capturedRequestList).toHaveLength(1));
      });
    }
    const clickUpdate = (): void => {
      act(() => findButton((button) => button.getAttribute('aria-label') === `${taskTitle} 수정`).click());
    };
    clickUpdate();
    if (!expanded) {
      await act(async () => {
        await vi.waitFor(() => expect(capturedRequestList).toHaveLength(1));
      });
    }
    await act(async () => {
      await vi.waitFor(() => expect(container.querySelector('#task-amount')).not.toBeNull());
    });
    const amount = container.querySelector<HTMLInputElement>('#task-amount');
    const description = container.querySelector<HTMLTextAreaElement>('#task-description');
    if (!amount || !description) throw new Error('Missing task fields');
    expect(amount.value).toBe('0');
    changeValue(description, '첫 번째 수정');
    changeValue(amount, '5');
    act(() => findButton((button) => button.textContent === '업무 저장').click());
    await act(async () => {
      await vi.waitFor(() =>
        expect(capturedRequestList.filter((request) => request.path.endsWith('/update'))).toHaveLength(1),
      );
    });
    if (landing === 'before') {
      await act(async () => {
        oldDetailResponse.resolve(Response.json(detailPayload));
        await vi.waitFor(() => expect(context.queryClient.getQueryState(detailKey)?.fetchStatus).not.toBe('fetching'));
      });
      await act(async () => {
        updateResponse.resolve(Response.json(savedFirst));
        await vi.waitFor(() => expect(container.querySelector('#task-title')).toBeNull());
      });
    } else {
      await act(async () => {
        updateResponse.resolve(Response.json(savedFirst));
        await vi.waitFor(() => expect(container.querySelector('#task-title')).toBeNull());
        await vi.waitFor(() => expect(listRequestCount).toBeGreaterThan(0));
      });
      await act(async () => {
        oldDetailResponse.resolve(Response.json(detailPayload));
        await vi.waitFor(() => expect(context.queryClient.getQueryState(detailKey)?.fetchStatus).toBe('idle'));
      });
    }
    await act(async () => {
      await vi.waitFor(() => expect(listRequestCount).toBeGreaterThan(0));
    });
    clickUpdate();
    await act(async () => {
      await vi.waitFor(() => expect(container.querySelector('#task-amount')).not.toBeNull());
    });
    const reopenedAmount = container.querySelector<HTMLInputElement>('#task-amount');
    const reopenedDescription = container.querySelector<HTMLTextAreaElement>('#task-description');
    if (!reopenedAmount || !reopenedDescription) throw new Error('Missing reopened task fields');
    expect(reopenedAmount.value).toBe('5');
    changeValue(reopenedDescription, '두 번째 수정');
    act(() => findButton((button) => button.textContent === '업무 저장').click());
    await act(async () => {
      await vi.waitFor(() =>
        expect(capturedRequestList.filter((request) => request.path.endsWith('/update'))).toHaveLength(2),
      );
      await vi.waitFor(() => expect(container.querySelector('#task-title')).toBeNull());
    });
    const secondUpdateRequest = capturedRequestList.filter((request) => request.path.endsWith('/update'))[1];
    expect(secondUpdateRequest).toBeDefined();
    expect(JSON.parse(secondUpdateRequest?.body ?? '{}')).toEqual({ taskDesc: '두 번째 수정' });
    clickUpdate();
    await act(async () => {
      await vi.waitFor(() => expect(container.querySelector('#task-amount')).not.toBeNull());
    });
    expect(container.querySelector<HTMLInputElement>('#task-amount')?.value).toBe('5');
    expect(container.querySelector<HTMLTextAreaElement>('#task-description')?.value).toBe('두 번째 수정');
    const failuresBeforeListRelease = detailFailureCount;
    await act(async () => {
      listGate.resolve(Response.json(firstPagePayload));
      await vi.waitFor(() => expect(detailFailureCount).toBeGreaterThan(failuresBeforeListRelease));
      await vi.waitFor(() => expect(context.queryClient.isFetching()).toBe(0));
    });
    expect(context.queryClient.getQueryState(detailKey)?.status).toBe('error');
    act(() => findButton((button) => button.textContent === '취소').click());
    await act(async () => {
      await vi.waitFor(() => expect(container.querySelector('#task-title')).toBeNull());
    });
    clickUpdate();
    await act(async () => {
      await vi.waitFor(() => expect(container.querySelector('#task-amount')).not.toBeNull());
    });
    expect(container.querySelector<HTMLInputElement>('#task-amount')?.value).toBe('5');
    expect(container.querySelector<HTMLTextAreaElement>('#task-description')?.value).toBe('두 번째 수정');
  },
);

test('keeps a removed detail cache empty when an update finishes', async () => {
  const context = createTaskContext();
  const detailKey = queryKey(GET_TASK, { path: { taskId: 1 } });
  const onSaved = vi.fn<(taskId: number, isNew: boolean) => void>();
  const updateResponse = createResponseDeferred();
  context.queryClient.setQueryData(detailKey, detailPayload);
  fetchMock.mockImplementation(async (input) => {
    await captureRequest(input);
    return updateResponse.promise;
  });
  renderView(
    <TaskEditor context={context} initial={detailPayload.result} onClose={vi.fn()} onSaved={onSaved} />,
    context,
  );
  changeValue(container.querySelector<HTMLInputElement>('#task-amount') ?? new HTMLInputElement(), '5');
  act(() => findButton((button) => button.textContent === '업무 저장').click());
  await act(async () => {
    await vi.waitFor(() => expect(capturedRequestList).toHaveLength(1));
  });
  context.queryClient.removeQueries({ queryKey: detailKey, exact: true });
  await act(async () => {
    updateResponse.resolve(Response.json({ ...detailPayload, result: { ...detailPayload.result, taskAmt: '5' } }));
    await vi.waitFor(() => expect(onSaved).toHaveBeenCalledExactlyOnceWith(1, false));
  });
  expect(context.queryClient.getQueryData(detailKey)).toBeUndefined();
});

test.each([
  [99, 0, 1],
  [99, 6, 2],
  [4, 5, 1],
])(
  'loads page %i with a fresh count of %i and is sent to page %i, whose remembered count is replaced',
  async (page, totalCount, last) => {
    const context = createTaskContext();
    const search = { page, pageSize: 5, q: '한글', taskSt: 'ready' as const };
    const listMetaObj = { ...emptyPayload.result.listMetaObj, page, totalCount, q: search.q, taskSt: search.taskSt };
    const keyOf = (listPage: number) =>
      queryKey(LIST_TASKS, { query: { q: search.q, taskSt: search.taskSt, page: listPage, size: 5 } });
    // Counts remembered from before must not decide: either page may have changed by now.
    const remembered = {
      ...firstPagePayload,
      result: { ...firstPagePayload.result, listMetaObj: { ...listMetaObj, page: last, totalCount: page * 5 } },
    };
    context.queryClient.setQueryData(keyOf(last), remembered, { updatedAt: Date.now() - 2 });
    context.queryClient.setQueryData(
      keyOf(page),
      { ...emptyPayload, result: { taskList: [], listMetaObj } },
      { updatedAt: Date.now() - 1 },
    );
    fetchMock.mockImplementation(async () => Response.json({ ...emptyPayload, result: { taskList: [], listMetaObj } }));
    await expect(loadTasks({ context, deps: search })).rejects.toMatchObject({
      status: 307,
      options: { to: '/dashboard/tasks', search: { ...search, page: last }, replace: true },
    });
    expect(fetchMock).toHaveBeenCalledOnce();
    await expect(loadTasks({ context, deps: { ...search, page: last } })).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    // Nothing newer disagrees any more, so the page is not requested again.
    await expect(loadTasks({ context, deps: { ...search, page: last } })).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledTimes(2);

    fetchMock.mockImplementation(async () =>
      Response.json({
        ...emptyPayload,
        result: { ...firstPagePayload.result, listMetaObj: { ...listMetaObj, totalCount: page * 5 } },
      }),
    );
    await expect(loadTasks({ context, deps: search })).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledTimes(3);
  },
);

test.each([
  [99, 0, 1],
  [99, 6, 2],
  [4, 5, 1],
])(
  'an open page %i is replaced only after a fresh count of %i leaves page %i as the last',
  async (page, totalCount, last) => {
    const context = createTaskContext();
    const search = { page, pageSize: 5, q: '한글', taskSt: 'ready' as const };
    const onSearch = vi.fn(async () => {});
    const response = createResponseDeferred();
    fetchMock.mockReturnValueOnce(response.promise);
    renderView(<TasksView context={context} search={search} onSearch={onSearch} />, context);
    const filter = container.querySelector<HTMLInputElement>('#task-filter');
    if (!filter) throw new Error('Missing filter');
    changeValue(filter, '아직 적용하지 않은 초안');
    expect(readMove()).toBeNull();
    await act(async () => {
      response.resolve(
        Response.json({
          ...emptyPayload,
          result: {
            taskList: [],
            listMetaObj: { ...emptyPayload.result.listMetaObj, page, totalCount, q: search.q, taskSt: search.taskSt },
          },
        }),
      );
      await vi.waitFor(() => expect(context.queryClient.isFetching()).toBe(0));
    });
    expect(readMove()).toEqual({ to: '/dashboard/tasks', search: { ...search, page: last }, replace: true });
    expect(container.textContent).not.toContain('조건에 맞는 업무가 없습니다.');
    expect(container.textContent).not.toContain(`${page} / ${last}`);
    context.queryClient.setQueryData(
      queryKey(LIST_TASKS, { query: { q: search.q, taskSt: search.taskSt, page: last, size: 5 } }),
      firstPagePayload,
    );
    renderView(<TasksView context={context} search={{ ...search, page: last }} onSearch={onSearch} />, context);
    expect(readMove()).toBeNull();
    expect(container.textContent).toContain(taskTitle);
    expect(filter.isConnected).toBe(true);
    expect(filter.value).toBe('아직 적용하지 않은 초안');
    expect(onSearch).not.toHaveBeenCalled();
  },
);

test('a remembered page is reused unless a newer list of the same filters disagrees on the count', async () => {
  const context = createTaskContext();
  const now = Date.now();
  /** Remember one list as received `age` ms ago. */
  const remember = (query: TaskFilterValues & { size?: number }, totalCount: number, age: number): void => {
    const listMetaObj = {
      ...firstPagePayload.result.listMetaObj,
      q: query.q ?? '',
      taskSt: query.taskSt ?? '',
      totalCount,
    };
    context.queryClient.setQueryData(
      queryKey(LIST_TASKS, { query }),
      { ...firstPagePayload, result: { ...firstPagePayload.result, listMetaObj } },
      { updatedAt: now - age },
    );
  };
  fetchMock.mockImplementation(async () => Response.json(firstPagePayload));
  remember({ size: 5 }, 6, 10);
  remember({ size: 10 }, 7, 20);
  remember({ q: '한글', size: 5 }, 1, 0);
  remember({ taskSt: 'done', size: 5 }, 1, 0);
  remember({ size: 50 }, 6, 0);
  await loadTasks({ context, deps: { pageSize: 5 } });
  expect(fetchMock).not.toHaveBeenCalled();
  remember({ size: 10 }, 7, 0);
  await loadTasks({ context, deps: { pageSize: 5 } });
  expect(fetchMock).toHaveBeenCalledOnce();
});

test('stale overrun metadata cannot navigate during a refetch or after failure', async () => {
  const context = createTaskContext();
  const onSearch = vi.fn(async () => {});
  const key = queryKey(LIST_TASKS, { query: { page: 2, size: 5 } });
  context.queryClient.setQueryData(key, emptyPayload);
  await context.queryClient.invalidateQueries({ queryKey: key, exact: true });
  const response = createResponseDeferred();
  fetchMock.mockReturnValueOnce(response.promise);
  renderView(<TasksView context={context} search={{ page: 2, pageSize: 5 }} onSearch={onSearch} />, context);
  expect(readMove()).toBeNull();
  await act(async () => {
    response.resolve(Response.json({ code: 'DB_503_NOT_READY', message: '오류' }, { status: 503 }));
    await vi.waitFor(() => expect(context.queryClient.getQueryState(key)?.status).toBe('error'));
  });
  expect(container.textContent).toContain('다시 시도');
  expect(container.textContent).not.toContain('조건에 맞는 업무가 없습니다.');
  expect(readMove()).toBeNull();
  expect(onSearch).not.toHaveBeenCalled();
});

test('changing the final ready task to done recovers the applied search, not the draft', async () => {
  const context = createTaskContext();
  const search = { page: 2, pageSize: 5, taskSt: 'ready' as const, q: '한글' };
  const onSearch = vi.fn(async () => {});
  const meta = { ...lastPagePayload.result.listMetaObj, q: search.q, taskSt: search.taskSt };
  const otherList = queryKey(LIST_TASKS, { query: { taskSt: 'done' } });
  const otherDetail = queryKey(GET_TASK, { path: { taskId: 2 } });
  const selectedDetail = queryKey(GET_TASK, { path: { taskId: 1 } });
  const summary = queryKey(GET_STATS);
  context.queryClient.setQueryData(otherList, emptyPayload);
  context.queryClient.setQueryData(otherDetail, { ...detailPayload, result: { ...detailPayload.result, taskId: 2 } });
  context.queryClient.setQueryData(summary, {
    status: true,
    message: '',
    result: { totalCount: 6, totalTaskAmt: '0', taskStSummaryList: [] },
  });
  const invalidate = vi.spyOn(context.queryClient, 'invalidateQueries');
  const key = queryKey(LIST_TASKS, { query: { page: 2, size: 5, taskSt: search.taskSt, q: search.q } });
  context.queryClient.setQueryData(key, {
    ...lastPagePayload,
    result: { ...lastPagePayload.result, listMetaObj: meta },
  });
  context.queryClient.setQueryData(queryKey(GET_TASK, { path: { taskId: 1 } }), detailPayload);
  fetchMock.mockImplementation(async (input) => {
    const request = await captureRequest(input);
    if (request.path.endsWith('/update'))
      return Response.json({ ...detailPayload, result: { ...detailPayload.result, taskSt: 'done' } });
    if (request.path.endsWith('/1')) return Response.json(detailPayload);
    return Response.json({
      ...emptyPayload,
      result: { taskList: [], listMetaObj: { ...meta, totalCount: 5 } },
    });
  });
  renderView(<TasksView context={context} search={search} onSearch={onSearch} />, context);
  const filter = container.querySelector<HTMLInputElement>('#task-filter');
  if (!filter) throw new Error('Missing filter');
  changeValue(filter, '수정 중');
  act(() => findButton((button) => button.textContent === '수정').click());
  const status = container.querySelector<HTMLSelectElement>('#task-status');
  if (!status) throw new Error('Missing status');
  act(() => {
    status.value = 'done';
    status.dispatchEvent(new Event('change', { bubbles: true }));
  });
  act(() => findButton((button) => button.textContent === '업무 저장').click());
  await act(async () => {
    await vi.waitFor(() => expect(context.queryClient.getQueryData(key)).toMatchObject({ result: { taskList: [] } }));
  });
  expect(JSON.parse(capturedRequestList[0].body)).toEqual({ taskSt: 'done' });
  expect(invalidate).toHaveBeenCalledWith({ queryKey: selectedDetail, exact: true });
  expect(context.queryClient.getQueryState(otherList)?.isInvalidated).toBe(true);
  expect(context.queryClient.getQueryState(summary)?.isInvalidated).toBe(true);
  expect(context.queryClient.getQueryState(otherDetail)?.isInvalidated).toBe(false);
  expect(readMove()).toEqual({ to: '/dashboard/tasks', search: { ...search, page: 1 }, replace: true });
  expect(onSearch).not.toHaveBeenCalled();
  expect(filter.value).toBe('수정 중');
});

test.each(['inline', 'detail', 'detail refetch', 'update', 'delete'])(
  'retires a missing task after a %s 404 and refetches the list',
  async (operation) => {
    const context = createTaskContext();
    const onSearch = vi.fn(async () => {});
    const key = queryKey(LIST_TASKS, { query: { page: 1, size: 5 } });
    const detailKey = queryKey(GET_TASK, { path: { taskId: 1 } });
    context.queryClient.setQueryData(key, firstPagePayload);
    if (operation !== 'inline' && operation !== 'detail') context.queryClient.setQueryData(detailKey, detailPayload);
    const refresh = createResponseDeferred();
    fetchMock.mockImplementation(async (request) => {
      const { path } = await captureRequest(request);
      if (path.endsWith('/task')) return refresh.promise;
      return Response.json({ status: false, code: 'TASK_404_NOT_FOUND', message: '업무가 없습니다.' }, { status: 404 });
    });
    renderView(<TasksView context={context} search={{ page: 1, pageSize: 5 }} onSearch={onSearch} />, context);
    const filter = container.querySelector<HTMLInputElement>('#task-filter');
    if (!filter) throw new Error('Missing task filter');
    changeValue(filter, '입력 중');
    const action = operation === 'delete' ? '삭제' : '수정';
    const trigger = findButton((button) => button.textContent === (operation === 'inline' ? taskTitle : action));
    trigger.focus();
    act(() => trigger.click());
    if (operation === 'detail refetch') {
      const title = container.querySelector<HTMLInputElement>('dialog[open] #task-title');
      if (!title) throw new Error('Missing edited task title');
      title.focus();
      changeValue(title, '수정 중인 업무');
      expect(document.activeElement).toBe(title);
      await act(async () => {
        await context.queryClient.invalidateQueries({ queryKey: detailKey, exact: true });
      });
    }
    if (operation === 'update') {
      changeValue(container.querySelector<HTMLInputElement>('#task-title') ?? new HTMLInputElement(), '수정한 제목');
      act(() => findButton((button) => button.textContent === '업무 저장').click());
    }
    if (operation === 'delete') act(() => findButton((button) => button.textContent === '업무 삭제 확인').click());
    await act(async () => {
      await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    });
    expect(container.querySelector('dialog[open]')).toBeNull();
    expect(document.activeElement).toBe(findButton((button) => button.id === 'new-task'));
    // A failed delete is announced by the central alarm, so the list adds no second notice.
    expect(container.querySelector('[data-position="inline"] [role="status"]')?.textContent).toBe(
      operation === 'delete' ? undefined : '업무가 없습니다.',
    );
    if (operation !== 'delete')
      expect(container.querySelector('[data-position="inline"] [data-tone="error"]')).not.toBeNull();
    expect(container.textContent).not.toContain(taskTitle);
    expect(container.textContent).not.toContain('등록된 업무가 없습니다.');
    expect(context.queryClient.getQueryData(detailKey)).toBeUndefined();
    expect(filter.value).toBe('입력 중');
    await act(async () => {
      refresh.resolve(
        Response.json({
          ...emptyPayload,
          result: { taskList: [], listMetaObj: { ...emptyPayload.result.listMetaObj, page: 1, totalCount: 0 } },
        }),
      );
      await vi.waitFor(() => expect(context.queryClient.isFetching()).toBe(0));
    });
    expect(container.textContent).toContain('등록된 업무가 없습니다.');
    // One failure retires the row once: no second detail read and no second list refresh.
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(onSearch).not.toHaveBeenCalled();
  },
);

test.each(['edit', 'filter', 'removed row', 'create during delete'])(
  'preserves the current interaction on delayed task removal: %s',
  async (interaction) => {
    const context = createTaskContext();
    const otherTask = { ...detailPayload.result, taskId: 2, taskNm: '다른 업무' };
    const key = queryKey(LIST_TASKS, { query: { page: 1, size: 5 } });
    const remaining = {
      ...firstPagePayload,
      result: {
        taskList: [otherTask],
        listMetaObj: { ...firstPagePayload.result.listMetaObj, totalCount: 1 },
      },
    };
    context.queryClient.setQueryData(key, {
      ...firstPagePayload,
      result: {
        taskList: [detailPayload.result, otherTask],
        listMetaObj: { ...firstPagePayload.result.listMetaObj, totalCount: 2 },
      },
    });
    context.queryClient.setQueryData(queryKey(GET_TASK, { path: { taskId: 2 } }), {
      ...detailPayload,
      result: otherTask,
    });
    const delayed = createResponseDeferred();
    fetchMock.mockReturnValueOnce(delayed.promise).mockResolvedValueOnce(Response.json(remaining));
    renderView(<TasksView context={context} search={{ page: 1, pageSize: 5 }} onSearch={vi.fn()} />, context);
    const add = findButton((button) => button.id === 'new-task');
    const isDelete = interaction === 'create during delete';
    if (isDelete) {
      act(() => findButton((button) => button.getAttribute('aria-label') === `${taskTitle} 삭제`).click());
      act(() => findButton((button) => button.textContent === '업무 삭제 확인').click());
    } else {
      const toggle = findButton((button) => button.textContent === taskTitle);
      toggle.focus();
      act(() => toggle.click());
    }
    await act(async () => {
      await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    });
    if (interaction === 'edit')
      act(() => findButton((button) => button.getAttribute('aria-label') === '다른 업무 수정').click());
    if (isDelete) act(() => add.click());
    const selector = interaction === 'filter' ? '#task-filter' : 'dialog[open] #task-title';
    if (interaction !== 'removed row') {
      const input = container.querySelector<HTMLInputElement>(selector);
      if (!input) throw new Error(`Missing draft field: ${selector}`);
      input.focus();
      changeValue(input, '작성 중인 초안');
    }

    await act(async () => {
      delayed.resolve(
        isDelete
          ? Response.json({ status: true, message: '', result: { taskId: 1 } })
          : Response.json(
              { status: false, code: 'TASK_404_NOT_FOUND', message: '원본 업무가 없습니다.' },
              { status: 404 },
            ),
      );
      await vi.waitFor(() => expect(context.queryClient.getQueryData(key)).toEqual(remaining));
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(container.textContent).not.toContain(taskTitle);
    expect(container.textContent).toContain(otherTask.taskNm);
    expect(container.querySelector('[data-position="inline"] [role="status"]')?.textContent).toBe(
      isDelete ? '업무를 삭제했습니다.' : '원본 업무가 없습니다.',
    );
    if (interaction === 'removed row') {
      expect(document.activeElement).toBe(add);
    } else {
      const draft = container.querySelector<HTMLInputElement>(selector);
      expect(draft?.value).toBe('작성 중인 초안');
      expect(document.activeElement).toBe(draft);
    }
  },
);

test('keeps an edited draft on ordinary failure and cancels without another write', async () => {
  const context = createTaskContext();
  const onMissing = vi.fn();
  const onClose = vi.fn();
  context.queryClient.setQueryData(queryKey(GET_TASK, { path: { taskId: 1 } }), detailPayload);
  fetchMock.mockResolvedValueOnce(
    Response.json({ status: false, code: 'VALIDATION_ERROR', message: '제목을 확인하세요.' }, { status: 400 }),
  );
  renderView(
    <TaskUpdateEditor context={context} taskId={1} onClose={onClose} onMissing={onMissing} onSaved={vi.fn()} />,
    context,
  );
  const title = container.querySelector<HTMLInputElement>('#task-title');
  if (!title) throw new Error('Missing task title');
  changeValue(title, '저장하지 못한 초안');
  act(() => findButton((button) => button.textContent === '업무 저장').click());
  await act(async () => {
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
  });
  expect(container.textContent).toContain('제목을 확인하세요.');
  expect(onMissing).not.toHaveBeenCalled();
  expect(onClose).not.toHaveBeenCalled();
  expect(title.value).toBe('저장하지 못한 초안');
  act(() => findButton((button) => button.textContent === '취소').click());
  expect(onClose).toHaveBeenCalledOnce();
  expect(fetchMock).toHaveBeenCalledOnce();
});

test('deletes from the last page, invalidation recovers to the previous page and restores focus', async () => {
  const context = createTaskContext();
  const onSearch = vi.fn<
    (nextSearch: { q?: string; taskSt?: string; page?: number; pageSize?: number }) => Promise<void>
  >(async () => {});
  context.queryClient.setQueryData(queryKey(LIST_TASKS, { query: { page: 2, size: 5 } }), lastPagePayload);
  fetchMock.mockImplementation(async (input) => {
    const captured = await captureRequest(input);
    if (captured.path.endsWith('/delete')) return Response.json({ status: true, message: '', result: { taskId: 1 } });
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
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  });
  expect(readMove()).toEqual({ to: '/dashboard/tasks', search: { page: 1, pageSize: 5 }, replace: true });
  expect(onSearch).not.toHaveBeenCalled();
  expect(container.textContent).not.toContain('조건에 맞는 업무가 없습니다.');
  expect(document.activeElement).toBe(newTaskButton);
  const notice = container.querySelector('[data-position="inline"]');
  expect(notice?.textContent).toContain('업무를 삭제했습니다.');
  const dismiss = notice?.querySelector('button');
  if (!dismiss) throw new Error('Missing feedback control');
  dismiss.focus();
  act(() => dismiss.click());
  expect(container.textContent).not.toContain('업무를 삭제했습니다.');
  expect(document.activeElement).toBe(newTaskButton);
});

const invalidTaskStatusMessage = 'Invalid option: expected one of "ready"|"pending"|"running"|"done"|"failed"';

test.each(['create', 'update'] as const)(
  'shows one first invalid field notice in the %s modal through confirm and Escape',
  async (mode) => {
    const context = createTaskContext();
    const onSaved = vi.fn<(taskId: number, isNew: boolean) => void>();
    const onClose = vi.fn<() => void>();
    if (mode === 'update') {
      context.queryClient.setQueryData(queryKey(GET_TASK, { path: { taskId: 1 } }), detailPayload);
      renderView(
        <ValidationHost>
          <TaskUpdateEditor context={context} taskId={1} onClose={onClose} onMissing={vi.fn()} onSaved={onSaved} />
        </ValidationHost>,
        context,
      );
    } else {
      renderView(
        <ValidationHost>
          <TaskEditor context={context} onClose={onClose} onSaved={onSaved} />
        </ValidationHost>,
        context,
      );
    }
    const title = container.querySelector<HTMLInputElement>('#task-title');
    const status = container.querySelector<HTMLSelectElement>('#task-status');
    const amount = container.querySelector<HTMLInputElement>('#task-amount');
    if (!title || !status || !amount) throw new Error('Missing task fields');
    if (mode === 'update') changeValue(title, '');
    changeValue(amount, '1e999');
    chooseArchivedStatus();

    const submitAndExpectNotice = async (): Promise<HTMLDialogElement> => {
      await act(async () => {
        findButton((button) => button.textContent === '업무 저장').click();
        await Promise.resolve();
      });
      const noticeList = container.querySelectorAll<HTMLDialogElement>('dialog[role="alertdialog"][open]');
      expect(noticeList).toHaveLength(1);
      const notice = noticeList[0];
      if (!notice) throw new Error('Missing task validation notice');
      expect(container.querySelector('[role="alert"]')).toBeNull();
      expect(container.querySelectorAll('dialog[role="alertdialog"]')).toHaveLength(1);
      expect(fetchMock).not.toHaveBeenCalled();
      expect(context.notificationStore.getState().notificationList).toHaveLength(0);
      expect(
        container.querySelector('dialog[data-variant="modal"]:not([role="alertdialog"])')?.hasAttribute('open'),
      ).toBe(true);
      return notice;
    };

    let notice = await submitAndExpectNotice();
    expect(notice.textContent).toContain('제목을 입력해 주세요.');
    expect(title.getAttribute('aria-invalid')).toBe('true');
    expect(status.getAttribute('aria-invalid')).toBe('true');
    expect(amount.getAttribute('aria-invalid')).toBe('true');
    act(() => notice.querySelector('button')?.click());
    await vi.waitFor(() => expect(document.activeElement).toBe(title));
    expect(container.querySelector('[role="alertdialog"]')).toBeNull();

    notice = await submitAndExpectNotice();
    expect(notice.textContent).toContain('제목을 입력해 주세요.');
    act(() => {
      notice.dispatchEvent(new Event('cancel', { bubbles: true, cancelable: true }));
    });
    await vi.waitFor(() => expect(document.activeElement).toBe(title));
    expect(container.querySelector('[role="alertdialog"]')).toBeNull();
    expect(
      container.querySelector('dialog[data-variant="modal"]:not([role="alertdialog"])')?.hasAttribute('open'),
    ).toBe(true);

    changeValue(title, ' 한글 업무 ');
    notice = await submitAndExpectNotice();
    expect(notice.textContent).toContain(invalidTaskStatusMessage);
    expect(notice.textContent).not.toContain('제목을 입력해 주세요.');
    act(() => notice.querySelector('button')?.click());
    await vi.waitFor(() => expect(document.activeElement).toBe(status));

    act(() => {
      status.value = 'ready';
      status.dispatchEvent(new Event('change', { bubbles: true }));
    });
    notice = await submitAndExpectNotice();
    expect(notice.textContent).toContain('유효한 금액을 입력해 주세요.');
    act(() => notice.querySelector('button')?.click());
    await vi.waitFor(() => expect(document.activeElement).toBe(amount));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(context.notificationStore.getState().notificationList).toHaveLength(0);
  },
);

test.each([
  ['0', '0'],
  ['12.5', '12.5'],
  [' -05000.50 ', '-5000.5'],
])(
  'trims padded text and sends amount %j as %j while keeping the draft and idempotency key on failure',
  async (amountValue, expectedAmount) => {
    const context = createTaskContext();
    const onSaved = vi.fn<(taskId: number, isNew: boolean) => void>();
    const message = '잠시 후 다시 시도해 주세요.';
    fetchMock.mockImplementation(async (input) => {
      await captureRequest(input);
      if (capturedRequestList.length === 1) {
        return Response.json(
          { status: false, code: 'TASK_429', message },
          { status: 429, headers: { 'Retry-After': '5' } },
        );
      }
      return Response.json(
        { ...detailPayload, result: { ...detailPayload.result, taskId: 7, taskNm: '새 업무' } },
        { status: 201 },
      );
    });
    renderView(<TaskEditor context={context} onClose={vi.fn()} onSaved={onSaved} />, context);
    const title = container.querySelector<HTMLInputElement>('#task-title');
    const description = container.querySelector<HTMLTextAreaElement>('#task-description');
    const amount = container.querySelector<HTMLInputElement>('#task-amount');
    if (!title || !description || !amount) throw new Error('Missing task fields');
    changeValue(title, '  패딩 업무  ');
    changeValue(description, '  패딩 설명  ');
    changeValue(amount, amountValue);
    const submit = findButton((button) => button.textContent === '업무 저장');
    await act(async () => {
      submit.click();
      await vi.waitFor(() => expect(capturedRequestList).toHaveLength(1));
      await vi.waitFor(() => expect(container.textContent).toContain(message));
    });
    expect(JSON.parse(capturedRequestList[0].body)).toEqual({
      taskNm: '패딩 업무',
      taskSt: 'ready',
      taskDesc: '패딩 설명',
      taskAmt: expectedAmount,
    });
    expect(capturedRequestList[0].idempotencyKey).toMatch(/^[\da-f-]{36}$/);
    expect(title.value).toBe('  패딩 업무  ');
    expect(description.value).toBe('  패딩 설명  ');
    expect(amount.value).toBe(amountValue);
    expect(onSaved).not.toHaveBeenCalled();
    await act(async () => {
      submit.click();
      await vi.waitFor(() => expect(onSaved).toHaveBeenCalledExactlyOnceWith(7, true));
    });
    expect(capturedRequestList).toHaveLength(2);
    expect(capturedRequestList[1].body).toBe(capturedRequestList[0].body);
    expect(capturedRequestList[1].idempotencyKey).toBe(capturedRequestList[0].idempotencyKey);
  },
);
