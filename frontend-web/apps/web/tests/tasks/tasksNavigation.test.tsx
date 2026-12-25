// @vitest-environment happy-dom
/**
 * 파일명: tests/tasks/tasksNavigation.test.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 실제 라우터에서 업무 필터와 방문 기록의 일치, 범위 초과 쪽의 이동 검증
 */

import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { getByLabel, getByRole, queryAllByRole } from '../../../../tools/testQueries.ts';
import { LIST_TASKS } from '../../src/features/tasks/taskOperations.ts';
import { queryKey } from '../../src/lib/api/queryKey.ts';
import { getRouter } from '../../src/router.tsx';

vi.mock('../../src/styles/app.css?url', () => ({ default: 'data:text/css,' }));
vi.mock(import('@tanstack/react-start/server'), async (importOriginal) => ({
  ...(await importOriginal()),
  getCookie: () => undefined,
}));

let root: Root;
let router: ReturnType<typeof getRouter>;
/** 서버에 저장된 업무 제목. 번호는 순서에 1을 더한 값 */
let storedNameList: string[];
/** 목록 조회에 쓰인 쪽 번호 */
let requestedPageList: string[];
/** 다음 목록 응답을 늦추는 약속 */
let listGate: Promise<void> | undefined;
/** 상세를 읽은 횟수. 숫자이면 목록에는 있지만 상세는 404인 업무로 취급 */
let missingReadCount: number | undefined;
/** 다음 목록 조회의 실패 여부 */
let isListFailing: boolean;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  storedNameList = ['가 하나', '가 둘', '나 셋'];
  requestedPageList = [];
  listGate = undefined;
  missingReadCount = undefined;
  isListFailing = false;
  root = createRoot(document);
});

afterEach(() => {
  act(() => root.unmount());
  document.replaceChildren(document.implementation.createHTMLDocument().documentElement);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** @description 저장 순서로 번호를 정한 업무 */
const createTask = (taskNm: string, index: number) => ({
  taskId: index + 1,
  taskNm,
  taskDesc: `${taskNm} 설명`,
  taskSt: 'ready',
  taskAmt: '0',
  tagJson: [],
  insertDt: '2026-12-24T14:30:00.000+00:00',
  updateDt: '2026-12-24T14:30:00.000+00:00',
});

/** @description 검색·쪽·삭제를 실제로 처리하는 BFF 대역 */
const reply = async (request: Request): Promise<Response> => {
  const { pathname, searchParams } = new URL(request.url);
  const path = pathname.replace(/^\/api\/bff/, '');
  if (path.endsWith('/session')) return Response.json({ authenticated: true });
  const success = (result: object) => Response.json({ status: true, message: '', result });
  const deleted = /\/task\/(\d+)\/delete$/.exec(path);
  if (deleted) {
    storedNameList.splice(Number(deleted[1]) - 1, 1);
    return success({ taskId: Number(deleted[1]) });
  }
  const detailId = /\/task\/(\d+)$/.exec(path)?.[1];
  if (detailId && missingReadCount !== undefined) {
    missingReadCount += 1;
    return Response.json({ status: false, code: 'TASK_404_NOT_FOUND', message: '업무가 없습니다.' }, { status: 404 });
  }
  if (detailId) return success(createTask(storedNameList[Number(detailId) - 1], Number(detailId) - 1));
  if (path.endsWith('/stats')) return success({ totalCount: 0, totalTaskAmt: '0', taskStSummaryList: [] });
  const keyword = searchParams.get('q') ?? '';
  const page = Number(searchParams.get('page') ?? 1);
  const size = Number(searchParams.get('size') ?? 20);
  requestedPageList.push(String(page));
  const gate = listGate;
  listGate = undefined;
  await gate;
  if (isListFailing) {
    isListFailing = false;
    return Response.json({ status: false, code: 'DB_503_NOT_READY', message: '점검 중' }, { status: 503 });
  }
  const matched = storedNameList.map(createTask).filter(({ taskNm }) => taskNm.includes(keyword));
  return success({
    taskList: matched.slice((page - 1) * size, page * size),
    listMetaObj: {
      page,
      size,
      sort: 'insert_dt_desc',
      q: keyword,
      taskSt: searchParams.get('taskSt') ?? '',
      totalCount: matched.length,
    },
  });
};

/** @description 라우터와 조회의 후속 렌더링을 반영하며 조건이 맞을 때까지 대기 */
const settle = (check: () => void): Promise<void> =>
  vi.waitFor(async () => {
    await act(() => new Promise((resolve) => setTimeout(resolve)));
    check();
  });

/** @description 방문 기록을 가진 실제 라우트 트리로 업무 화면 열기 */
const openTasks = async (...entryList: string[]): Promise<void> => {
  router = getRouter();
  router.options.context.apiClient = reply;
  router.update({ history: createMemoryHistory({ initialEntries: entryList }), context: router.options.context });
  act(() => root.render(<RouterProvider router={router} />));
  await settle(() => expect(document.querySelector('ul[aria-busy="false"]')).not.toBeNull());
};

const click = (name: string) =>
  act(async () => {
    const last = queryAllByRole<HTMLButtonElement>(document, 'button', name).at(-1);
    if (!last) throw new Error(`Missing button: ${name}`);
    last.focus();
    last.click();
  });
const type = (value: string) =>
  act(async () => {
    const keyword = getByLabel(document, '업무 검색');
    keyword.focus();
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(keyword), 'value')?.set?.call(keyword, value);
    keyword.dispatchEvent(new InputEvent('input', { bubbles: true, data: value }));
  });
const choose = (label: string, value: string) =>
  act(async () => {
    const select = getByLabel<HTMLSelectElement>(document, label);
    select.value = value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
const readForm = () => ({
  q: getByLabel(document, '업무 검색').value,
  taskSt: getByLabel<HTMLSelectElement>(document, '상태 필터').value,
  pageSize: getByLabel<HTMLSelectElement>(document, '페이지당 업무').value,
});
/** @description 장식 글리프를 뺀 버튼 글자 */
const visibleText = (element: Element): string => {
  const copy = element.cloneNode(true) as Element;
  for (const hidden of copy.querySelectorAll('[aria-hidden="true"]')) hidden.remove();
  return (copy.textContent ?? '').trim();
};
const nameList = () => [...document.querySelectorAll('ul[aria-busy] [aria-expanded]')].map(visibleText);

test('Back and Forward reopen the filter form with the applied search, status and page size', async () => {
  await openTasks('/dashboard/tasks?page=2&pageSize=1');
  expect(nameList()).toEqual(['가 둘']);
  await type('가');
  await choose('상태 필터', 'ready');
  await choose('페이지당 업무', '1');
  await click('필터 적용');
  await settle(() => expect(nameList()).toEqual(['가 하나']));
  expect(router.state.location.search).toEqual({ q: '가', taskSt: 'ready', page: 1, pageSize: 1 });
  await type('적용하지 않은 초안');

  act(() => router.history.back());
  await settle(() => expect(nameList()).toEqual(['가 둘']));
  expect(router.state.location.search).toEqual({ page: 2, pageSize: 1 });
  expect(readForm()).toEqual({ q: '', taskSt: '', pageSize: '1' });

  act(() => router.history.forward());
  await settle(() => expect(nameList()).toEqual(['가 하나']));
  expect(readForm()).toEqual({ q: '가', taskSt: 'ready', pageSize: '1' });
});

test.each(['가', '123', ' 한글  검색 '])(
  'applying the own search %j keeps the input, its focus and what is typed next',
  async (keyword) => {
    storedNameList = ['가 하나', '123', '한글  검색'];
    await openTasks('/dashboard/tasks');
    const input = getByLabel(document, '업무 검색');
    await type(keyword);
    await act(async () => {
      input.form?.requestSubmit();
    });
    await type('이어서 입력');
    await settle(() => expect(nameList()).toHaveLength(1));
    expect(router.state.location.search).toMatchObject({ q: keyword.trim(), page: 1 });
    expect(getByLabel(document, '업무 검색')).toBe(input);
    expect(document.activeElement).toBe(input);
    expect(input.value).toBe('이어서 입력');
  },
);

test('retrying a failed page does not hide the pages visited before it', async () => {
  await openTasks('/dashboard/tasks?pageSize=1');
  await click('다음');
  await settle(() => expect(nameList()).toEqual(['가 둘']));
  isListFailing = true;
  await click('다음');
  await settle(() => expect(document.body.textContent).toContain('점검 중'));
  await click('다시 시도');
  await settle(() => expect(nameList()).toEqual(['나 셋']));
  await click('이전');
  await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
  expect(nameList()).toEqual(['가 둘']);
  expect(document.activeElement?.textContent).toBe('이전');
});

/** @description 다음 목록 응답을 늦추고 여는 함수 반환 */
const holdList = (): (() => void) => {
  let openGate = () => {};
  listGate = new Promise((resolve) => {
    openGate = resolve;
  });
  return openGate;
};

test('an own search cancelled with Back leaves the form at the URL, and Forward restores it', async () => {
  await openTasks('/dashboard/tasks?q=가');
  const openGate = holdList();
  await type('셋');
  await act(async () => getByLabel(document, '업무 검색').form?.requestSubmit());
  await act(async () => router.history.back());
  openGate();
  await settle(() => expect(readForm().q).toBe('가'));
  await type('다른 초안');
  act(() => router.history.forward());
  await settle(() => expect(nameList()).toEqual(['나 셋']));
  expect(readForm()).toEqual({ q: '셋', taskSt: '', pageSize: '20' });
});

test('clearing the filters and pressing Back before they are gone keeps them in the form', async () => {
  await openTasks('/dashboard/tasks?q=가');
  const openGate = holdList();
  await click('필터 초기화');
  expect(readForm().q).toBe('');
  await act(async () => router.history.back());
  openGate();
  await settle(() => expect(readForm().q).toBe('가'));
  expect(nameList()).toEqual(['가 하나', '가 둘']);
  await click('필터 초기화');
  await settle(() => expect(nameList()).toHaveLength(3));
  expect(readForm().q).toBe('');
  expect(document.activeElement).toBe(getByLabel(document, '업무 검색'));
});

test('a visited page that must be read again keeps the current list and focus until it arrives', async () => {
  await openTasks('/dashboard/tasks?pageSize=1');
  await click('다음');
  await settle(() => expect(nameList()).toEqual(['가 둘']));
  await click('다음');
  await settle(() => expect(nameList()).toEqual(['나 셋']));
  storedNameList.push('다 넷');
  await act(() => router.options.context.queryClient.invalidateQueries({ queryKey: queryKey(LIST_TASKS) }));
  await settle(() => expect(document.body.textContent).toContain('업무 4건'));
  const openGate = holdList();
  await click('이전');
  await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
  expect(nameList()).toEqual(['나 셋']);
  expect(document.activeElement?.textContent).toBe('이전');
  openGate();
  await settle(() => expect(nameList()).toEqual(['가 둘']));
  expect(document.body.textContent).toContain('업무 4건');
  expect(document.activeElement?.textContent).toBe('이전');
});

test('moving between pages keeps a draft, and the menu link drops it with the applied filters', async () => {
  await openTasks('/dashboard/tasks?q=가&pageSize=1');
  const input = getByLabel(document, '업무 검색');
  expect(readForm()).toEqual({ q: '가', taskSt: '', pageSize: '1' });
  await type('초안');
  await click('다음');
  await settle(() => expect(nameList()).toEqual(['가 둘']));
  act(() => router.history.back());
  await settle(() => expect(nameList()).toEqual(['가 하나']));
  expect(getByLabel(document, '업무 검색')).toBe(input);
  expect(input.value).toBe('초안');

  const menu = getByRole(document, 'navigation', '작업 공간');
  await act(async () => getByRole(menu, 'link', '업무').click());
  await settle(() => expect(nameList()).toHaveLength(3));
  expect(readForm()).toEqual({ q: '', taskSt: '', pageSize: '20' });
});

test('a title opens only its own details', async () => {
  await openTasks('/dashboard/tasks');
  await click('가 둘');
  await settle(() => expect(document.body.textContent).toContain('가 둘 설명'));
  expect(document.querySelectorAll('ul[aria-busy] [aria-expanded="true"]')).toHaveLength(1);
  expect(document.body.textContent).not.toContain('가 하나 설명');
});

test('a row that the list keeps returning after its details are gone is closed, not requested again', async () => {
  await openTasks('/dashboard/tasks');
  await click('가 하나');
  await settle(() => expect(document.body.textContent).toContain('가 하나 설명'));
  missingReadCount = 0;
  requestedPageList = [];
  await click('가 둘');
  await settle(() => expect(requestedPageList).toHaveLength(1));
  await settle(() => expect(nameList()).toHaveLength(3));
  expect([...document.querySelectorAll('ul[aria-busy] [aria-expanded="true"]')].map(visibleText)).toEqual(['가 하나']);
  expect(document.body.textContent).toContain('업무가 없습니다.');
  expect(missingReadCount).toBe(1);
});

test('a direct address past the last page is replaced in the loader and keeps its filters', async () => {
  await openTasks('/dashboard', '/dashboard/tasks?q=가&page=99&pageSize=1');
  expect(router.state.location.search).toEqual({ q: '가', page: 2, pageSize: 1 });
  expect(nameList()).toEqual(['가 둘']);
  expect(readForm()).toEqual({ q: '가', taskSt: '', pageSize: '1' });
  // The view never opened on page 99, and Back does not return to it.
  expect(requestedPageList.filter((page) => page === '99')).toHaveLength(1);
  expect(router.history.length).toBe(2);
});

test('a list that shrinks on another device moves to a page with the new count', async () => {
  await openTasks('/dashboard/tasks?pageSize=1&page=3');
  await click('이전');
  await settle(() => expect(nameList()).toEqual(['가 둘']));
  await click('다음');
  await settle(() => expect(nameList()).toEqual(['나 셋']));
  requestedPageList = [];
  storedNameList = ['가 하나', '새 둘째'];
  await act(() =>
    router.options.context.queryClient.refetchQueries({ queryKey: queryKey(LIST_TASKS), type: 'active' }),
  );
  await settle(() => expect(nameList()).toEqual(['새 둘째']));
  expect(document.body.textContent).toContain('업무 2건');
  expect(requestedPageList).toEqual(['3', '2']);
});

test('deleting the only task of the last page moves back, and the page opens again once it has a task', async () => {
  await openTasks('/dashboard/tasks?page=3&pageSize=1');
  expect(nameList()).toEqual(['나 셋']);
  await click('나 셋 삭제');
  await click('업무 삭제 확인');
  await settle(() => expect(nameList()).toEqual(['가 둘']));
  expect(router.state.location.search).toEqual({ page: 2, pageSize: 1 });
  expect(router.history.length).toBe(1);
  expect(document.activeElement).toBe(getByRole(document, 'button', '업무 추가'));
  expect(document.body.textContent).toContain('업무를 삭제했습니다.');

  // Another device adds a task: the remembered count of page 3 must not send the user back.
  storedNameList.push('다 넷');
  await act(() => router.options.context.queryClient.invalidateQueries());
  await settle(() => expect(document.body.textContent).toContain('업무 3건'));
  await click('다음');
  await settle(() => expect(nameList()).toEqual(['다 넷']));
  expect(router.state.location.search).toEqual({ page: 3, pageSize: 1 });
});
