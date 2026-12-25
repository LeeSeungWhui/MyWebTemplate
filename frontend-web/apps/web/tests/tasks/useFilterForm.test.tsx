// @vitest-environment happy-dom
/**
 * 파일명: tests/tasks/useFilterForm.test.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 필터 폼을 새로 여는 조건과 스스로 적용한 필터를 구분하는 순서 검증
 */

import { act, useEffect } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { type TaskFilterValues, useFilterForm } from '../../src/features/tasks/useFilterForm.ts';

let root: Root;
let form: ReturnType<typeof useFilterForm>;

/** 훅의 최신 반환값을 드러내는 하네스 */
const FormHarness = ({ filters }: { filters: TaskFilterValues }) => {
  const control = useFilterForm(filters);
  useEffect(() => {
    form = control;
  });
  return null;
};

/** @description URL 필터가 바뀐 화면 렌더링 */
const visit = (filters: TaskFilterValues): void => act(() => root.render(<FormHarness filters={filters} />));

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  root = createRoot(document.createElement('div'));
});

afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
});

test.each<[string, TaskFilterValues]>([
  ['search text', { q: '나', taskSt: 'ready', pageSize: 5 }],
  ['status', { q: '가', taskSt: 'done', pageSize: 5 }],
  ['page size', { q: '가', taskSt: 'ready', pageSize: 10 }],
])('a changed %s alone reopens the form with the URL values', (_name, filters) => {
  visit({ q: '가', taskSt: 'ready', pageSize: 5 });
  const { formKey } = form;
  visit({ q: '가', taskSt: 'ready', pageSize: 5 });
  expect(form.formKey).toBe(formKey);
  visit(filters);
  expect(form).toMatchObject({ formKey: formKey + 1, openedFilters: filters });
});

test('an omitted page size and the default of 20 are the same filters', () => {
  visit({});
  const { formKey } = form;
  visit({ pageSize: 20 });
  expect(form.formKey).toBe(formKey);
});

test('quick own searches keep the form, and a later visit to either of them reopens it', () => {
  visit({});
  const { formKey } = form;
  act(() => form.markSent({ q: '가' }));
  act(() => form.markSent({ q: '나' }));
  visit({ q: '나' });
  expect(form.formKey).toBe(formKey);
  visit({ q: '가' });
  expect(form).toMatchObject({ formKey: formKey + 1, openedFilters: { q: '가' } });
  visit({ q: '나' });
  expect(form.formKey).toBe(formKey + 2);
});

test('an own search that never arrived is undone and not taken for its own later', () => {
  visit({ q: '처음' });
  const { formKey } = form;
  act(() => form.markSent({ q: '가' }));
  act(() => form.settleSent());
  expect(form).toMatchObject({ formKey: formKey + 1, openedFilters: { q: '처음' } });
  visit({ q: '가' });
  expect(form).toMatchObject({ formKey: formKey + 2, openedFilters: { q: '가' } });
  act(() => form.markSent({ q: '나' }));
  visit({ taskSt: 'done' });
  visit({ q: '나' });
  expect(form).toMatchObject({ formKey: formKey + 4, openedFilters: { q: '나' } });
});

test('a finished move leaves the form alone when the filters arrived or stayed the same', () => {
  visit({});
  const { formKey } = form;
  act(() => form.markSent({ q: '가' }));
  act(() => form.markSent({ q: '가' }));
  visit({ q: '가' });
  act(() => form.settleSent());
  act(() => form.markSent({ q: '가', pageSize: 20 }));
  act(() => form.settleSent());
  act(() => form.markSent({ q: '나' }));
  act(() => form.markSent({ q: '가' }));
  act(() => form.settleSent());
  expect(form.formKey).toBe(formKey);
});

test('clearing outside the form reopens it at once and not again when the URL arrives', () => {
  visit({ q: '가', pageSize: 5 });
  const { formKey } = form;
  act(() => form.reopen({ pageSize: 5 }));
  expect(form).toMatchObject({ formKey: formKey + 1, openedFilters: { pageSize: 5 } });
  visit({ pageSize: 5 });
  expect(form.formKey).toBe(formKey + 1);
});
