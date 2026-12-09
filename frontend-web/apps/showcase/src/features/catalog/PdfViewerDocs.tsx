/**
 * 파일명: src/features/catalog/PdfViewerDocs.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 로컬 PDF 페이지·확대·샘플 누락과 워커 해제를 살펴보는 예제
 */

import { CheckButton } from '../../components/CheckButton';
import { PdfViewer } from '../../components/PdfViewer';
import { samplePdfBytes } from '../../fixtures/samplePdf';
import { useEasyObjRef } from '../../lib/easy/useEasyObjRef';

/** @description 로컬 PDF 페이지·확대·샘플 누락과 워커 해제를 살펴보는 예제 */
function PdfViewerDocs() {
  const [ui, uiRef] = useEasyObjRef(() => ({ missing: false }));
  const uiObj = uiRef.current;
  return (
    <div className="min-w-0 space-y-3">
      <CheckButton
        label="누락된 PDF 보기"
        checked={ui.missing}
        onChange={(missing) => {
          uiObj.missing = missing;
        }}
      />
      <PdfViewer
        key={ui.missing ? 'missing' : 'sample'}
        title="카탈로그 PDF"
        loadBytes={ui.missing ? undefined : samplePdfBytes}
      />
    </div>
  );
}

export { PdfViewerDocs };
