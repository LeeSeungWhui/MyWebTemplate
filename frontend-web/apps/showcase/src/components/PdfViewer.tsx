/**
 * 파일명: src/components/PdfViewer.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 동일 Origin PDF worker와 Canvas 문서 미리보기
 */

import { Button } from '@myweb/ui/Button';
import { surfaceClassName } from '@myweb/ui/Card';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import type { DocumentInitParameters } from 'pdfjs-dist/types/src/display/api';
import { useEffect, useRef, useState } from 'react';
import { useEasyObjRef } from '../lib/easy/useEasyObjRef';

type PdfViewerProps = { title: string; loadBytes?: () => Uint8Array };

/** @description 동일 Origin의 정적 worker에 로컬 PDF 바이트 전달 */
async function openLocalDocument(data: Uint8Array) {
  const [pdf, workerUrl] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?worker&url'),
  ]);
  const worker = new Worker(workerUrl.default, { type: 'module' });
  const pdfWorker = pdf.PDFWorker.create({ port: worker });
  const options: DocumentInitParameters = {
    data,
    worker: pdfWorker,
    useWasm: false,
    disableFontFace: true,
  };
  const loading = pdf.getDocument(options);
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
}

/** @description 전용 worker 기반 PDF 페이지 표시·이동·확대 및 문서 수명 관리 */
function PdfViewer({ title, loadBytes }: PdfViewerProps) {
  const [document, setDocument] = useState<PDFDocumentProxy>();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [ui, uiRef] = useEasyObjRef(() => ({ page: 1, zoom: 100, rendered: false, failed: false }));
  const uiObj = uiRef.current;

  /** @description 바이트 로딩과 화면 이탈 시 문서·worker 종료 */
  useEffect(() => {
    if (!loadBytes) return;
    let cancelled = false;
    let dispose: (() => void) | undefined;
    void openLocalDocument(loadBytes())
      .then(async (task) => {
        if (cancelled) {
          task.dispose();
          return;
        }
        dispose = task.dispose;
        const loaded = await task.loaded;
        if (!cancelled) setDocument(loaded);
      })
      .catch(() => {
        if (!cancelled) uiRef.current.failed = true;
      });
    return () => {
      cancelled = true;
      dispose?.();
    };
  }, [loadBytes, uiRef]);

  /** @description 표시 중인 페이지·확대 배율만 그림과 상태에 반영 */
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!document || !canvas || !loadBytes) return;
    let cancelled = false;
    let renderTask: RenderTask | undefined;
    void document
      .getPage(ui.page)
      .then(async (page) => {
        if (cancelled) return;
        const viewport = page.getViewport({ scale: ui.zoom / 100 });
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        renderTask = page.render({ canvas, viewport });
        await renderTask.promise;
        if (!cancelled) uiRef.current.rendered = true;
      })
      .catch(() => {
        if (!cancelled) uiRef.current.failed = true;
      });
    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [document, loadBytes, ui.page, ui.zoom, uiRef]);

  if (!loadBytes)
    return (
      <p role="status" className="rounded-md border border-line bg-surface p-4 text-muted">
        PDF 샘플이 없습니다.
      </p>
    );
  if (ui.failed)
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
            size="sm"
            tone="secondary"
            disabled={!document || ui.page <= 1}
            onClick={() => {
              uiObj.rendered = false;
              uiObj.page -= 1;
            }}
          >
            이전 페이지
          </Button>
          <Button
            type="button"
            size="sm"
            tone="secondary"
            disabled={!document || ui.page >= document.numPages}
            onClick={() => {
              uiObj.rendered = false;
              uiObj.page += 1;
            }}
          >
            다음 페이지
          </Button>
          <Button
            type="button"
            size="sm"
            tone="secondary"
            disabled={!document || ui.zoom <= 75}
            onClick={() => {
              uiObj.rendered = false;
              uiObj.zoom -= 25;
            }}
          >
            축소
          </Button>
          <Button
            type="button"
            size="sm"
            tone="secondary"
            disabled={!document || ui.zoom >= 175}
            onClick={() => {
              uiObj.rendered = false;
              uiObj.zoom += 25;
            }}
          >
            확대
          </Button>
          <p
            role="status"
            className="rounded-md bg-surface px-2.5 py-1 text-xs font-medium text-muted tabular-nums"
          >
            {ui.rendered && document
              ? `${ui.page} / ${document.numPages} 페이지 · ${ui.zoom}%`
              : 'PDF 페이지를 표시하는 중입니다.'}
          </p>
        </div>
      </div>
      <div className="flex justify-center-safe overflow-auto bg-page p-4">
        <canvas
          ref={canvasRef}
          width={480}
          height={360}
          role="img"
          aria-label={`${title} ${ui.page} 페이지`}
          className="block shrink-0 rounded-sm bg-white shadow-md"
        />
      </div>
    </section>
  );
}

export { PdfViewer };
