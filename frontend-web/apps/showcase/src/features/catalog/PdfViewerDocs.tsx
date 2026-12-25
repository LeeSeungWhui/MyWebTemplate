/**
 * 파일명: src/features/catalog/PdfViewerDocs.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 로컬 PDF 페이지·확대·샘플 누락과 워커 해제를 살펴보는 예제
 */

import { type JSX, useState } from 'react';
import { CheckButton } from '../../components/CheckButton.tsx';
import { PdfViewer } from '../../components/PdfViewer.tsx';
import { samplePdfBytes } from '../../fixtures/samplePdf.ts';

/**
 * @description 로컬 PDF 페이지·확대·샘플 누락과 워커 해제를 살펴보는 예제
 * @returns 누락 상태를 전환하는 PDF 미리보기
 * @throws 없음
 */
const PdfViewerDocs = (): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */
  const [isMissing, setIsMissing] = useState(false);

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <div className="min-w-0 space-y-3">
      <CheckButton label="누락된 PDF 보기" checked={isMissing} onChange={setIsMissing} />
      <PdfViewer
        key={isMissing ? 'missing' : 'sample'}
        title="카탈로그 PDF"
        onLoadBytes={isMissing ? undefined : samplePdfBytes}
      />
    </div>
  );
};

export { PdfViewerDocs };
