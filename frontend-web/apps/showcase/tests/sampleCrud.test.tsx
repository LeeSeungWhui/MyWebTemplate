// @vitest-environment happy-dom
/**
 * 파일명: tests/sampleCrud.test.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 업무 CRUD의 추가·수정·삭제·검색·페이지 이동과 안정 ID·중복 제출 회귀 검증
 */

import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { getByLabel, getByRole, queryAllByRole } from '../../../tools/testQueries.ts';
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

/** @description React 제어 입력에 새 문자열 값 전달 */
const changeValue = (control: HTMLInputElement | HTMLSelectElement, nextValue: string): void => {
  act(() => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(control), 'value')?.set?.call(control, nextValue);
    control.dispatchEvent(new InputEvent('input', { bubbles: true, data: nextValue }));
    if (control instanceof HTMLSelectElement) control.dispatchEvent(new Event('change', { bubbles: true }));
  });
};

/** @description 클릭 뒤 폼 검증·라우터 이동까지 반영 */
const click = async (element: HTMLElement): Promise<void> => {
  await act(async () => {
    element.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
};

/** @description 이름으로 화면의 버튼 조회 */
const button = (name: string): HTMLButtonElement => getByRole<HTMLButtonElement>(container, 'button', name);

/** @description 업무 편집의 제목 입력 */
const titleInput = (): HTMLInputElement => getByLabel(container, '업무 제목');

/** @description 표에 보이는 업무의 제목·상태 */
const rows = (): string[][] =>
  [...container.querySelectorAll('table tbody tr')].map((row) =>
    [...row.querySelectorAll('td')].slice(0, 2).map((cell) => cell.textContent ?? ''),
  );

/** @description 표에 보이는 업무 제목 */
const titles = (): string[] => rows().map(([title]) => title);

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
  changeValue(titleInput(), title);
  await click(button('업무 추가'));
};

/** @description 검색어와 상태를 골라 검색 제출 */
const search = async (keyword: string, status: string): Promise<void> => {
  changeValue(getByLabel(container, '업무 검색'), keyword);
  changeValue(getByLabel<HTMLSelectElement>(container, '상태 필터'), status);
  await click(button('검색'));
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
  const rowCountBefore = rows().length;
  await submitTitle('새 업무 정리');
  expect(document.activeElement).toBe(titleInput());
  expect(container.textContent).toContain('새 업무 정리');
  expect(rows()).toHaveLength(rowCountBefore);
  await click(button('업무 추가'));
  expect(container.textContent?.match(/새 업무 정리/g)).toHaveLength(1);
}, 20_000);

test('adds the chosen status, trims the title and resets the editor for the next task', async () => {
  await renderCrud('/sample/crud?page=2');
  changeValue(getByLabel<HTMLSelectElement>(container, '업무 상태'), '진행');
  await submitTitle('  배포 점검  ');
  expect(rows()[0]).toEqual(['배포 점검', '진행']);
  expect(container.textContent).toContain('1 / 3 페이지');
  expect(titleInput().value).toBe('');
  expect(getByLabel<HTMLSelectElement>(container, '업무 상태').value).toBe('대기');
}, 20_000);

test('refuses a blank title with a message and adds no row', async () => {
  await renderCrud('/sample/crud');
  const before = titles();
  await submitTitle('   ');
  expect(getByRole(document.body, 'alertdialog').textContent).toContain('업무 제목을 입력해 주세요.');
  expect(titleInput().getAttribute('aria-invalid')).toBe('true');
  expect(titles()).toEqual(before);
}, 20_000);

test('reopening the same row resets the draft before saving in place', async () => {
  await renderCrud('/sample/crud');
  const edit = button('프로젝트 브리프 정리 수정');
  await click(edit);
  expect(titleInput().value).toBe('프로젝트 브리프 정리');
  expect(document.activeElement).toBe(titleInput());
  changeValue(titleInput(), '임시 초안');
  await click(edit);
  expect(titleInput().value).toBe('프로젝트 브리프 정리');
  changeValue(titleInput(), '브리프 최종 정리');
  changeValue(getByLabel<HTMLSelectElement>(container, '업무 상태'), '대기');
  await click(button('업무 저장'));
  expect(rows()[0]).toEqual(['브리프 최종 정리', '대기']);
  expect(rows()).toHaveLength(3);
  expect(queryAllByRole(container, 'button', '편집 취소')).toEqual([]);
}, 20_000);

test('cancelling an edit clears the draft and leaves the row untouched', async () => {
  await renderCrud('/sample/crud');
  await click(button('디자인 검토 수정'));
  changeValue(titleInput(), '버릴 초안');
  await click(button('편집 취소'));
  expect(titleInput().value).toBe('');
  expect(button('업무 추가')).toBeDefined();
  expect(titles()).toEqual(['프로젝트 브리프 정리', '디자인 검토', '지표 초안 작성']);
}, 20_000);

test('keeps the row when deletion is cancelled and clears the editor when the edited row is deleted', async () => {
  await renderCrud('/sample/crud');
  await click(button('디자인 검토 수정'));
  await click(button('디자인 검토 삭제'));
  await click(button('취소'));
  expect(titles()).toContain('디자인 검토');
  expect(titleInput().value).toBe('디자인 검토');
  await click(button('디자인 검토 삭제'));
  await click(button('삭제 확인'));
  expect(titles()).toEqual(['프로젝트 브리프 정리', '지표 초안 작성', '키보드 흐름 점검']);
  expect(titleInput().value).toBe('');
  expect(queryAllByRole(container, 'button', '편집 취소')).toEqual([]);
}, 20_000);

test.each([
  ['  점검  ', '', ['키보드 흐름 점검']],
  ['', '완료', ['프로젝트 브리프 정리', '도움말 문구 정리']],
  ['정리', '완료', ['프로젝트 브리프 정리', '도움말 문구 정리']],
  ['정리', '진행', []],
])('filters by keyword "%s" and status "%s" from the first page', async (keyword, status, expected) => {
  await renderCrud('/sample/crud?page=2');
  await search(keyword, status);
  expect(titles().filter((title) => title !== '표시할 항목이 없습니다.')).toEqual(expected);
  expect(container.textContent).toContain('1 / 1 페이지');
});

test('moves between pages and clears the filter after a task is added', async () => {
  await renderCrud('/sample/crud');
  await click(button('다음'));
  expect(titles()).toEqual(['키보드 흐름 점검', '릴리스 안내 준비', '도움말 문구 정리']);
  await click(button('이전'));
  expect(titles()[0]).toBe('프로젝트 브리프 정리');
  await search('도움말', '');
  expect(titles()).toEqual(['도움말 문구 정리']);
  await submitTitle('검색 밖의 업무');
  expect(titles()[0]).toBe('검색 밖의 업무');
  expect(getByLabel(container, '업무 검색').value).toBe('');
}, 20_000);

test('returns to the first page when a search from page 2 still has several pages', async () => {
  await renderCrud('/sample/crud?page=2');
  await search('', '');
  expect(container.textContent).toContain('1 / 2 페이지');
  expect(titles()).toEqual(['프로젝트 브리프 정리', '디자인 검토', '지표 초안 작성']);
});

test('keeps the draft of the edited row when another row is deleted', async () => {
  await renderCrud('/sample/crud');
  await click(button('디자인 검토 수정'));
  changeValue(titleInput(), '고치는 중');
  await click(button('지표 초안 작성 삭제'));
  await click(button('삭제 확인'));
  expect(titles()).not.toContain('지표 초안 작성');
  expect(titleInput().value).toBe('고치는 중');
  await click(button('업무 저장'));
  expect(titles()).toContain('고치는 중');
  expect(titles()).not.toContain('디자인 검토');
}, 20_000);

test('resets the status filter after a task is added', async () => {
  await renderCrud('/sample/crud');
  await search('', '완료');
  await submitTitle('대기 업무');
  expect(getByLabel<HTMLSelectElement>(container, '상태 필터').value).toBe('');
  expect(rows()[0]).toEqual(['대기 업무', '대기']);
}, 20_000);

test('finds a title regardless of letter case', async () => {
  await renderCrud('/sample/crud');
  await submitTitle('API 점검');
  await search('Api', '');
  expect(titles()).toEqual(['API 점검']);
}, 20_000);

test('recovers the last valid page after deleting the final row of a page', async () => {
  await renderCrud('/sample/crud?page=2');
  for (const title of titles()) {
    await click(button(`${title} 삭제`));
    await click(button('삭제 확인'));
  }
  expect(container.textContent).toContain('1 / 1 페이지');
  expect(titles()).toEqual(['프로젝트 브리프 정리', '디자인 검토', '지표 초안 작성']);
}, 20_000);

test('restores the seeded rows on a fresh mount', async () => {
  await renderCrud('/sample/crud');
  await submitTitle('새 업무 정리');
  expect(document.activeElement).toBe(titleInput());
  expect(container.textContent).toContain('새 업무 정리');
  act(() => root.unmount());
  root = createRoot(container);
  await renderCrud('/sample/crud');
  expect(container.textContent).not.toContain('새 업무 정리');
  expect(container.textContent).toContain('프로젝트 브리프 정리');
}, 20_000);
