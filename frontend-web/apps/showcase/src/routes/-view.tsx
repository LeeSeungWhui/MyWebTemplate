/**
 * 파일명: src/routes/-view.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 홈 Showcase 화면
 */

import { Link } from '@tanstack/react-router';
import type { JSX } from 'react';
import { DemoLinks } from '../components/DemoLinks.tsx';
import { DemoPage } from '../components/DemoPage.tsx';
import { showcaseFixtureObj } from '../fixtures/overview.ts';

/**
 * @description 홈 정적 데모 및 상호작용 화면
 * @returns 샘플·참고 자료 탐색 화면
 * @throws 없음
 */
const HomeView = (): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <DemoPage
      label={`${import.meta.env.VITE_PROJECT_NAME} · 독립 데모`}
      title={`${import.meta.env.VITE_PROJECT_NAME} Showcase`}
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
          <DemoLinks links={showcaseFixtureObj.sampleLinkList} />
        </div>
        <div className="space-y-3">
          <h3 className="font-semibold">참고 자료</h3>
          <DemoLinks links={showcaseFixtureObj.referenceLinkList} />
        </div>
      </section>
    </DemoPage>
  );
};

export { HomeView };
