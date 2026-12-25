/**
 * 파일명: src/routes/portfolio/-view.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 포트폴리오 Showcase 화면
 */

import { buttonClassName } from '@myweb/ui/buttonClassName';
import { surfaceClassName } from '@myweb/ui/surfaceClassName';
import { Link } from '@tanstack/react-router';
import type { JSX } from 'react';
import { DemoPage } from '../../components/DemoPage.tsx';
import { showcaseFixtureObj } from '../../fixtures/overview.ts';

/**
 * @description 포트폴리오 정적 데모 및 상호작용 화면
 * @returns 적용 사례와 제안서 이동 화면
 * @throws 없음
 */
const PortfolioView = (): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <DemoPage
      label="적용 사례"
      title="Showcase 포트폴리오"
      description="템플릿을 활용한 세 가지 화면 구성을 소개합니다."
    >
      <ul className="grid gap-3 tablet:grid-cols-3">
        {showcaseFixtureObj.portfolioProjectList.map((project) => (
          <li key={project.title} className={`min-w-0 ${surfaceClassName}`}>
            <Link
              to={project.to}
              aria-label={project.title}
              className="block h-full space-y-2 rounded-lg p-5 hover:text-accent"
            >
              <p className="text-sm font-semibold text-accent">{project.subtitle}</p>
              <h2 className="text-heading font-semibold">{project.title}</h2>
              <p className="text-muted wrap-break-word break-keep">{project.description}</p>
            </Link>
          </li>
        ))}
      </ul>
      <Link to="/sample/portfolio" className={buttonClassName()}>
        제안서 미리보기
      </Link>
    </DemoPage>
  );
};

export { PortfolioView };
