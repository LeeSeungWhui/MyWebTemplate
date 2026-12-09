/**
 * 파일명: src/routes/sample/-view.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 샘플 모음 Showcase 화면
 */

import { DemoLinks } from '../../components/DemoLinks';
import { DemoPage } from '../../components/DemoPage';
import { sampleLinks } from '../../fixtures/overview';

/** @description 샘플 모음 정적 데모 및 상호작용 화면 */
function SampleView() {
  /* 7. 렌더링 ==== */
  return (
    <DemoPage
      label="샘플 모음"
      title="업무 화면 샘플"
      description="정적 예제 데이터로 완성된 흐름을 직접 테스트할 수 있습니다."
    >
      <section aria-labelledby="sample-pages" className="space-y-4">
        <h2 id="sample-pages" className="text-heading font-semibold">
          샘플 화면
        </h2>
        <DemoLinks links={sampleLinks} />
      </section>
    </DemoPage>
  );
}

export { SampleView };
