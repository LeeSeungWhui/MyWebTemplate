// @vitest-environment happy-dom
/**
 * 파일명: tests/pdfWorker.test.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: PDF 뷰어 이탈 시 문서 로딩 취소와 worker 자원 회수 검증
 */

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { PdfViewer } from '../src/components/PdfViewer.tsx';

const pdfMocks = vi.hoisted(() => ({
  workerDestroy: vi.fn(),
  workerTerminate: vi.fn(),
  documentDestroy: vi.fn(() => Promise.resolve()),
}));

vi.mock('pdfjs-dist', () => ({
  getDocument: vi.fn(() => ({
    promise: new Promise(() => undefined),
    destroy: pdfMocks.documentDestroy,
  })),
  PDFWorker: {
    create: vi.fn(() => ({ destroy: pdfMocks.workerDestroy })),
  },
}));
vi.mock('pdfjs-dist/build/pdf.worker.min.mjs?worker&url', () => ({ default: 'worker.mjs' }));

/** 가짜 PDF worker 계약 */
class FakeWorker {
  /** worker 종료 처리 */
  terminate = pdfMocks.workerTerminate;
}

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('Worker', FakeWorker);
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

test('disposes the worker when the viewer unmounts during document loading', async () => {
  act(() => root.render(<PdfViewer title="PDF 회수" onLoadBytes={() => new Uint8Array()} />));
  await act(async () => {
    await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  act(() => root.unmount());
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  expect(pdfMocks.documentDestroy).toHaveBeenCalledTimes(1);
  expect(pdfMocks.workerDestroy).toHaveBeenCalledTimes(1);
  expect(pdfMocks.workerTerminate).toHaveBeenCalledTimes(1);
});
