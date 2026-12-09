/**
 * 파일명: src/features/catalog/CatalogHero.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: v1 구현 카탈로그 소개와 v2 예제 안내
 */

/** @description 카탈로그 제목과 동작 예제 및 원문 범위 소개 */
function CatalogHero() {
  return (
    <section
      aria-labelledby="catalog-title"
      className="space-y-3 rounded-[12px] bg-accent p-5 text-on-accent tablet:p-8"
    >
      <p className="text-sm font-semibold">IMPLEMENTATION CATALOG</p>
      <h1 id="catalog-title" className="text-title font-semibold wrap-break-word break-keep">
        컴포넌트 카탈로그
      </h1>
      <p className="max-w-[620px] text-sm wrap-break-word break-keep">
        33가지 UI 구성 요소를 직접 확인하세요. 실제 동작과 v2 구현 코드를 나란히 제공해 화면 구성과
        재사용 시 필요한 상태·크기·입력 계약을 비교할 수 있습니다.
      </p>
      <ul className="flex flex-wrap gap-2 text-sm font-medium text-content">
        {['동작 예시', '구현 코드', '구현 검토용'].map((label) => (
          <li key={label} className="rounded-full bg-page px-3 py-1">
            {label}
          </li>
        ))}
      </ul>
    </section>
  );
}

export { CatalogHero };
