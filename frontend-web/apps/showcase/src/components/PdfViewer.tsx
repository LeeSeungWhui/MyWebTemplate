/**
 * 파일명: src/components/PdfViewer.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 동일 Origin PDF worker와 Canvas 문서 미리보기
 */

import { Button } from '@myweb/ui/Button';
import { surfaceClassName } from '@myweb/ui/surfaceClassName';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import type { DocumentInitParameters } from 'pdfjs-dist/types/src/display/api';
import { type JSX, useEffect, useRef, useState } from 'react';
import { useImmer } from 'use-immer';
import { useScrollTabStop } from '../lib/useScrollTabStop.ts';

/** PDF 뷰어 계약 */
interface PdfViewerProps {
  /** 문서 제목 */
  title: string;
  /** 로컬 PDF 바이트 공급 함수 */
  onLoadBytes?: () => Uint8Array;
}

/** PDF 표시 상태 계약 */
interface PdfViewState {
  /** 현재 페이지 번호 */
  page: number;
  /** 확대 배율 */
  zoom: number;
  /** 현재 페이지 렌더 완료 여부 */
  isRendered: boolean;
  /** 문서 로딩 실패 여부 */
  isFailed: boolean;
}

/** 로컬 PDF 로딩 작업 계약 */
interface LocalDocumentTask {
  /** 문서 로딩 완료 약속 */
  loaded: Promise<PDFDocumentProxy>;
  /** 로딩 완료 여부와 무관한 worker 자원 회수 */
  dispose: () => void;
}

/**
 * @description 동일 Origin의 정적 worker에 로컬 PDF 바이트 전달
 * @param pdfBytes - 로컬 PDF 원문 바이트
 * @returns 문서 로딩 약속과 자원 회수 함수
 * @throws 없음
 */
const openLocalDocument = async (pdfBytes: Uint8Array): Promise<LocalDocumentTask> => {
  const [pdf, workerUrl] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?worker&url'),
  ]);
  const worker = new Worker(workerUrl.default, { type: 'module' });
  const pdfWorker = pdf.PDFWorker.create({ port: worker });
  const documentInitMap: DocumentInitParameters = {
    data: pdfBytes,
    worker: pdfWorker,
    useWasm: false,
    disableFontFace: true,
  };
  const loading = pdf.getDocument(documentInitMap);
  return {
    loaded: loading.promise,
    /** @description 문서 로딩 완료 여부와 무관하게 worker 자원 회수 */
    dispose: () => {
      void loading
        .destroy()
        .catch(() => undefined)
        .finally(() => {
          pdfWorker.destroy();
          worker.terminate();
        });
    },
  };
};

/**
 * @description 전용 worker 기반 PDF 페이지 표시·이동·확대 및 문서 수명 관리
 * @param props - 문서 제목과 로컬 바이트 공급 함수
 * @returns 페이지 이동·확대·실패 상태가 있는 문서 뷰어
 * @throws 없음
 */
const PdfViewer = ({ title, onLoadBytes }: PdfViewerProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */
  const [pdfDocument, setPdfDocument] = useState<PDFDocumentProxy>();
  const [pdfViewState, updatePdfViewState] = useImmer<PdfViewState>({
    page: 1,
    zoom: 100,
    isRendered: false,
    isFailed: false,
  });

  /* 4. 커스텀 훅 ================================================================================================================== */
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { attachPanel, tabIndex } = useScrollTabStop();

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */
  /** @description 바이트 로딩과 화면 이탈 시 문서·worker 종료 */
  useEffect(() => {
    if (!onLoadBytes) return;
    let isCancelled = false;
    let disposeDocument: (() => void) | undefined;
    void openLocalDocument(onLoadBytes())
      .then(async (task) => {
        if (isCancelled) {
          task.dispose();
          return;
        }
        disposeDocument = task.dispose;
        const loadedDocument = await task.loaded;
        if (!isCancelled) setPdfDocument(loadedDocument);
      })
      .catch(() => {
        if (!isCancelled) {
          updatePdfViewState((draft) => {
            draft.isFailed = true;
          });
        }
      });
    return () => {
      isCancelled = true;
      disposeDocument?.();
    };
  }, [onLoadBytes, updatePdfViewState]);

  /** @description 표시 중인 페이지·확대 배율만 그림과 상태에 반영 */
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!pdfDocument || !canvas || !onLoadBytes) return;
    let isCancelled = false;
    let renderTask: RenderTask | undefined;
    void pdfDocument
      .getPage(pdfViewState.page)
      .then(async (page) => {
        if (isCancelled) return;
        const viewport = page.getViewport({ scale: pdfViewState.zoom / 100 });
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        renderTask = page.render({ canvas, viewport });
        await renderTask.promise;
        if (!isCancelled) {
          updatePdfViewState((draft) => {
            draft.isRendered = true;
          });
        }
      })
      .catch(() => {
        if (!isCancelled) {
          updatePdfViewState((draft) => {
            draft.isFailed = true;
          });
        }
      });
    return () => {
      isCancelled = true;
      renderTask?.cancel();
    };
  }, [pdfDocument, onLoadBytes, pdfViewState.page, pdfViewState.zoom, updatePdfViewState]);

  /* 7. 렌더링 ===================================================================================================================== */
  if (!onLoadBytes)
    return (
      <p role="status" className="rounded-md border border-line bg-surface p-4 text-muted">
        PDF 샘플이 없습니다.
      </p>
    );
  if (pdfViewState.isFailed)
    return (
      <p role="alert" className="rounded-md border border-danger bg-surface p-4 text-danger">
        PDF 문서를 열 수 없습니다.
      </p>
    );
  return (
    <section aria-label={title} className={`min-w-0 overflow-hidden ${surfaceClassName}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-subtle px-4 py-2.5">
        <h2 className="text-sm font-semibold text-content">{title}</h2>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            disabled={!pdfDocument || pdfViewState.page <= 1}
            size="sm"
            tone="secondary"
            onClick={() => {
              updatePdfViewState((draft) => {
                draft.isRendered = false;
                draft.page -= 1;
              });
            }}
          >
            이전 페이지
          </Button>
          <Button
            type="button"
            disabled={!pdfDocument || pdfViewState.page >= pdfDocument.numPages}
            size="sm"
            tone="secondary"
            onClick={() => {
              updatePdfViewState((draft) => {
                draft.isRendered = false;
                draft.page += 1;
              });
            }}
          >
            다음 페이지
          </Button>
          <Button
            type="button"
            disabled={!pdfDocument || pdfViewState.zoom <= 75}
            size="sm"
            tone="secondary"
            onClick={() => {
              updatePdfViewState((draft) => {
                draft.isRendered = false;
                draft.zoom -= 25;
              });
            }}
          >
            축소
          </Button>
          <Button
            type="button"
            disabled={!pdfDocument || pdfViewState.zoom >= 175}
            size="sm"
            tone="secondary"
            onClick={() => {
              updatePdfViewState((draft) => {
                draft.isRendered = false;
                draft.zoom += 25;
              });
            }}
          >
            확대
          </Button>
          <p role="status" className="rounded-md bg-surface px-2.5 py-1 text-xs font-medium text-muted tabular-nums">
            {pdfViewState.isRendered && pdfDocument
              ? `${pdfViewState.page} / ${pdfDocument.numPages} 페이지 · ${pdfViewState.zoom}%`
              : 'PDF 페이지를 표시하는 중입니다.'}
          </p>
        </div>
      </div>
      <section
        aria-label={`${title} 문서 영역`}
        tabIndex={tabIndex}
        ref={attachPanel}
        className="flex justify-center-safe overflow-auto bg-page p-4 focus-visible:-outline-offset-[0.1875rem]"
      >
        <canvas
          role="img"
          aria-label={`${title} ${pdfViewState.page} 페이지`}
          ref={canvasRef}
          width={480}
          height={360}
          className="block shrink-0 rounded-sm bg-white shadow-md"
        />
      </section>
    </section>
  );
};

export { PdfViewer };
