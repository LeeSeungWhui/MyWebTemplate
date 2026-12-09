/**
 * 파일명: src/routes/-view.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 홈 Showcase 화면
 */

import { Link } from '@tanstack/react-router';
import { DemoLinks } from '../components/DemoLinks';
import { DemoPage } from '../components/DemoPage';
import { referenceLinks, sampleLinks } from '../fixtures/overview';

/** @description 홈 정적 데모 및 상호작용 화면 */
function HomeView() {
  /* 7. 렌더링 ==== */
  return (
    <DemoPage
      label="MyWebTemplate · 독립 데모"
      title="MyWebTemplate Showcase"
      description="업무 화면과 인터랙티브 컴포넌트를 살펴보세요. 이 사이트의 예제 데이터는 실제 계정이나 서버와 연결되지 않습니다."
    >
      <section aria-labelledby="demo-pages" className="space-y-4">
        <h2 id="demo-pages" className="text-heading font-semibold">
          데모 둘러보기
        </h2>
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold">샘플 화면</h3>
            <Link
              to="/sample"
              className="inline-flex min-h-8 items-center text-sm font-medium text-accent hover:underline"
            >
              전체 보기 →
            </Link>
          </div>
          <DemoLinks links={sampleLinks} />
        </div>
        <div className="space-y-3">
          <h3 className="font-semibold">참고 자료</h3>
          <DemoLinks links={referenceLinks} />
        </div>
      </section>
    </DemoPage>
  );
}

export { HomeView };
