// @vitest-environment happy-dom
/**
 * 파일명: tests/pdfViewer.test.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: PDF 페이지 이동·확대·실패 안내와 화면 이탈 정리 검증
 */

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { getByRole, queryAllByRole } from '../../../tools/testQueries.ts';
import { PdfViewer } from '../src/components/PdfViewer.tsx';

const pdfMocks = vi.hoisted(() => ({
  getDocument: vi.fn(),
  workerDestroy: vi.fn(),
  workerTerminate: vi.fn(),
}));

vi.mock('pdfjs-dist', () => ({
  getDocument: pdfMocks.getDocument,
  PDFWorker: { create: vi.fn(() => ({ destroy: pdfMocks.workerDestroy })) },
}));
vi.mock('pdfjs-dist/build/pdf.worker.min.mjs?worker&url', () => ({ default: 'worker.mjs' }));

/** 가짜 PDF worker 계약 */
class FakeWorker {
  /** worker 종료 처리 */
  terminate = pdfMocks.workerTerminate;
}

const renderPage = vi.fn(() => ({ promise: Promise.resolve(), cancel: vi.fn() }));
const getPage = vi.fn(async (_page: number) => ({
  getViewport: ({ scale }: { scale: number }) => ({ width: 480 * scale, height: 360 * scale }),
  render: renderPage,
}));

/** @description 문서 로딩 결과 지정 */
const openWith = (loaded: Promise<unknown>): void => {
  pdfMocks.getDocument.mockReturnValue({ promise: loaded, destroy: () => Promise.resolve() });
};

const loadBytes = (): Uint8Array => new Uint8Array();

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('Worker', FakeWorker);
  openWith(Promise.resolve({ numPages: 2, getPage }));
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  act(() => root.unmount());
  // 늦게 끝나는 worker 회수가 다음 시험의 기록에 섞이지 않게 먼저 비운다.
  await settle();
  container.remove();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

/** @description 대기 중인 로딩·그리기 반영 */
const settle = async (): Promise<void> => {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
};

/** @description 뷰어 표시 후 문서 로딩 대기 */
const open = async (): Promise<void> => {
  act(() => root.render(<PdfViewer title="제안서" onLoadBytes={loadBytes} />));
  await vi.waitFor(async () => {
    await settle();
    expect(queryAllByRole(container, 'status')[0]?.textContent).not.toBe('PDF 페이지를 표시하는 중입니다.');
  });
};

/** @description 이름으로 찾은 버튼 */
const button = (name: string): HTMLButtonElement => getByRole<HTMLButtonElement>(container, 'button', name);

/** @description 버튼을 누르고 다시 그리기 대기 */
const press = async (name: string): Promise<void> => {
  act(() => button(name).click());
  await settle();
};

/** @description 페이지 안내 문구 */
const status = (): string | null => getByRole(container, 'status').textContent;

test('moves between the two pages and stops at both ends', async () => {
  await open();
  expect(status()).toBe('1 / 2 페이지 · 100%');
  expect(button('이전 페이지').disabled).toBe(true);
  await press('다음 페이지');
  expect(status()).toBe('2 / 2 페이지 · 100%');
  expect(getPage).toHaveBeenLastCalledWith(2);
  expect(getByRole(container, 'img').getAttribute('aria-label')).toBe('제안서 2 페이지');
  expect(button('다음 페이지').disabled).toBe(true);
  await press('이전 페이지');
  expect(status()).toBe('1 / 2 페이지 · 100%');
});

test('zooms the drawn page between 75% and 175%', async () => {
  await open();
  const canvas = getByRole<HTMLCanvasElement>(container, 'img');
  await press('축소');
  expect([status(), canvas.width, canvas.height]).toEqual(['1 / 2 페이지 · 75%', 360, 270]);
  expect(button('축소').disabled).toBe(true);
  for (let step = 0; step < 4; step += 1) await press('확대');
  expect([status(), canvas.width, canvas.height]).toEqual(['1 / 2 페이지 · 175%', 840, 630]);
  expect(button('확대').disabled).toBe(true);
});

test.each([
  ['the document cannot be opened', () => openWith(Promise.reject(new Error('broken')))],
  ['a page cannot be read', () => getPage.mockRejectedValueOnce(new Error('broken'))],
])('shows an error instead of the viewer when %s', async (_cause, arrange) => {
  arrange();
  act(() => root.render(<PdfViewer title="제안서" onLoadBytes={loadBytes} />));
  await vi.waitFor(async () => {
    await settle();
    expect(getByRole(container, 'alert').textContent).toBe('PDF 문서를 열 수 없습니다.');
  });
  expect(queryAllByRole(container, 'img')).toEqual([]);
});

test('cancels the unfinished drawing when the reader turns the page', async () => {
  const cancel = vi.fn();
  renderPage.mockReturnValueOnce({ promise: new Promise<void>(() => undefined), cancel });
  act(() => root.render(<PdfViewer title="제안서" onLoadBytes={loadBytes} />));
  await vi.waitFor(async () => {
    await settle();
    expect(renderPage).toHaveBeenCalled();
  });
  expect(status()).toBe('PDF 페이지를 표시하는 중입니다.');
  await press('다음 페이지');
  expect(cancel).toHaveBeenCalledOnce();
  expect(status()).toBe('2 / 2 페이지 · 100%');
});

test('releases the worker when the viewer leaves before pdf.js is ready', async () => {
  act(() => root.render(<PdfViewer title="제안서" onLoadBytes={loadBytes} />));
  act(() => root.unmount());
  await vi.waitFor(() => expect(pdfMocks.workerTerminate).toHaveBeenCalledOnce());
  expect(pdfMocks.workerDestroy).toHaveBeenCalledOnce();
});
