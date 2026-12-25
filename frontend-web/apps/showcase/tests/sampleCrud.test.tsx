// @vitest-environment happy-dom
/**
 * 파일명: tests/sampleCrud.test.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-13
 * 설명: 업무 CRUD의 안정 ID 편집·중복 제출·URL 페이지 복구 회귀 검증
 */

import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { crudSearch } from '../src/routes/sample/crud/-loader.ts';
import { routeTree } from '../src/routeTree.gen.ts';

vi.mock('../src/styles/app.css?url', () => ({ default: 'data:text/css,' }));
vi.mock(import('@tanstack/react-start/server'), () => ({ getCookie: vi.fn() }));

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

/** @description 식별자로 단일 요소 조회 */
const findNode = <T extends HTMLElement>(selector: string): T => {
  const element = container.querySelector<T>(selector);
  if (!element) throw new Error(`Missing rendered element ${selector}`);
  return element;
};

/** @description React 제어 입력에 새 문자열 값 전달 */
const changeValue = (control: HTMLInputElement | HTMLTextAreaElement, nextValue: string): void => {
  act(() => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(control), 'value')?.set?.call(control, nextValue);
    control.dispatchEvent(new InputEvent('input', { bubbles: true, data: nextValue }));
  });
};

/** @description 현재 URL을 포함한 CRUD 라우터 렌더링 */
const renderCrud = async (initialPath: string): Promise<void> => {
  const history = createMemoryHistory({ initialEntries: [initialPath] });
  const router = createRouter({ routeTree, history });
  await act(async () => {
    await router.load();
    root.render(<RouterProvider router={router} />);
    await Promise.resolve();
  });
};

/** @description 새 업무 제목으로 편집 폼 제출 */
const submitTitle = async (title: string): Promise<void> => {
  changeValue(findNode<HTMLInputElement>('#task-title'), title);
  await act(async () => {
    findNode<HTMLButtonElement>('button[type="submit"]').click();
    await Promise.resolve();
  });
};

test('keeps valid filters and falls back independently for invalid search fields', () => {
  expect(crudSearch.parse({})).toEqual({});
  const keyword = '가'.repeat(100);
  expect(crudSearch.parse({ keyword, status: '진행', page: 1 })).toEqual({ keyword, status: '진행', page: 1 });
  for (const page of [0, -1, 1.5, '2', Number.MAX_SAFE_INTEGER + 1]) {
    expect(crudSearch.parse({ keyword, status: '진행', page })).toEqual({ keyword, status: '진행', page: undefined });
  }
  expect(crudSearch.parse({ keyword: '가'.repeat(101), status: 'invalid', page: 2 })).toEqual({
    keyword: undefined,
    status: undefined,
    page: 2,
  });
});

test('adds a stable row once and keeps the filtered page state after navigation', async () => {
  await renderCrud('/sample/crud');
  const rowCountBefore = container.querySelectorAll('table tbody tr').length;
  await submitTitle('새 업무 정리');
  expect(document.activeElement).toBe(findNode('#task-title'));
  expect(container.textContent).toContain('새 업무 정리');
  expect(container.querySelectorAll('table tbody tr')).toHaveLength(rowCountBefore);
  await act(async () => {
    findNode<HTMLButtonElement>('button[type="submit"]').click();
    await Promise.resolve();
  });
  expect(container.textContent?.match(/새 업무 정리/g)).toHaveLength(1);
}, 20_000);

test('reopening the same row resets the draft before saving in place', async () => {
  await renderCrud('/sample/crud');
  const editButtonList = [...container.querySelectorAll<HTMLButtonElement>('button[aria-label$="수정"]')];
  await act(async () => {
    editButtonList[0].click();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  expect(findNode<HTMLInputElement>('#task-title').value).toBe('프로젝트 브리프 정리');
  expect(document.activeElement).toBe(findNode('#task-title'));
  changeValue(findNode<HTMLInputElement>('#task-title'), '임시 초안');
  await act(async () => {
    editButtonList[0].click();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  expect(findNode<HTMLInputElement>('#task-title').value).toBe('프로젝트 브리프 정리');
  changeValue(findNode<HTMLInputElement>('#task-title'), '브리프 최종 정리');
  await act(async () => {
    findNode<HTMLButtonElement>('button[type="submit"]').click();
    await Promise.resolve();
  });
  expect(container.textContent).toContain('브리프 최종 정리');
  expect(container.querySelectorAll('table tbody tr')).toHaveLength(3);
}, 20_000);

test('recovers the last valid page after deleting the final row of a page', async () => {
  await renderCrud('/sample/crud?page=2');
  const deleteButtonList = [...container.querySelectorAll<HTMLButtonElement>('button[aria-label$="삭제"]')];
  for (const deleteButton of deleteButtonList) {
    act(() => deleteButton.click());
    await act(async () => {
      const confirmButtonList = [...container.querySelectorAll<HTMLButtonElement>('dialog[open] button')];
      confirmButtonList.find((button) => button.textContent === '삭제 확인')?.click();
      await Promise.resolve();
    });
  }
  expect(container.textContent).toContain('1 / 1 페이지');
  expect(container.querySelectorAll('table tbody tr').length).toBeGreaterThan(0);
}, 20_000);

test('restores the seeded rows on a fresh mount', async () => {
  await renderCrud('/sample/crud');
  await submitTitle('새 업무 정리');
  expect(document.activeElement).toBe(findNode('#task-title'));
  expect(container.textContent).toContain('새 업무 정리');
  act(() => root.unmount());
  root = createRoot(container);
  await renderCrud('/sample/crud');
  expect(container.textContent).not.toContain('새 업무 정리');
  expect(container.textContent).toContain('프로젝트 브리프 정리');
}, 20_000);
