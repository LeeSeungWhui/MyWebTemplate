/**
 * 파일명: src/routes/sample/portfolio/-view.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 샘플 포트폴리오 Showcase 화면
 */

import { DemoPage } from '../../../components/DemoPage';
import { PdfViewer } from '../../../components/PdfViewer';
import { samplePdfBytes } from '../../../fixtures/samplePdf';

/** @description 샘플 포트폴리오 정적 데모 및 상호작용 화면 */
function SamplePortfolioView() {
  /* 7. 렌더링 ==== */
  return (
    <DemoPage
      label="샘플 05 · 문서"
      title="샘플 포트폴리오"
      description="업무 리포트의 요약·그래프 두 페이지를 추가 연결 없이 미리 볼 수 있습니다."
    >
      <PdfViewer title="리포트 제안서" loadBytes={samplePdfBytes} />
    </DemoPage>
  );
}

export { SamplePortfolioView };
