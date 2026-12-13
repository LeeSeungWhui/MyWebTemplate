/**
 * 파일명: src/features/catalog/CatalogHero.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: v1 구현 카탈로그 소개와 v2 예제 안내
 */

import type { JSX } from 'react';

/**
 * @description 카탈로그 제목과 동작 예제 및 원문 범위 소개
 * @returns 구현 카탈로그 소개 영역
 * @throws 없음
 */
const CatalogHero = (): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */
  const heroChipList = ['동작 예시', '구현 코드', '구현 검토용'];

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <section
      aria-labelledby="catalog-title"
      className="space-y-3 rounded-lg border border-line/40 bg-hero-surface p-6 text-hero-content shadow-sm tablet:p-8"
    >
      <p className="text-xs font-semibold tracking-normal text-hero-muted">구현 카탈로그</p>
      <h1 id="catalog-title" className="text-title font-semibold wrap-break-word break-keep">
        컴포넌트 카탈로그
      </h1>
      <p className="max-w-[38.75rem] text-sm text-hero-muted wrap-break-word break-keep">
        33가지 UI 구성 요소를 직접 확인하세요. 실제 동작과 v2 구현 코드를 나란히 제공해 화면 구성과 재사용 시 필요한
        상태·크기·입력 계약을 비교할 수 있습니다.
      </p>
      <ul className="flex flex-wrap gap-2">
        {heroChipList.map((chipLabel) => (
          <li
            key={chipLabel}
            className="rounded-full border border-hero-chip-border bg-hero-chip px-3 py-1 text-xs font-medium text-hero-content"
          >
            {chipLabel}
          </li>
        ))}
      </ul>
    </section>
  );
};

export { CatalogHero };
