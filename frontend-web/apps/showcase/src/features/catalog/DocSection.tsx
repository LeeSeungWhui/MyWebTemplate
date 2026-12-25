/**
 * 파일명: src/features/catalog/DocSection.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 컴포넌트 문서 설명·Props 카드·실행 예제의 공통 래퍼
 */

import type { ComponentType, JSX } from 'react';
import { CodeBlock } from './CodeBlock.tsx';

/** 카탈로그 Props 항목 계약 */
interface CatalogPropEntry {
  /** Props 이름 */
  name: string;
  /** Props 타입 표기 */
  type: string;
  /** 사용 계약 설명 */
  description: string;
}

/** 카탈로그 항목 계약 */
interface CatalogEntry {
  /** 문서 섹션 식별자 */
  id: string;
  /** 문서 섹션 제목 */
  label: string;
  /** 컴포넌트 설명 */
  description: string;
  /** Props 및 사용 계약 목록 */
  props: readonly CatalogPropEntry[];
  /** 라이브 예제 컴포넌트 */
  Example: ComponentType;
  /** 구현 원문 */
  source: string;
}

/** 문서 섹션 계약 */
interface DocSectionProps {
  /** 표시할 카탈로그 항목 */
  entry: CatalogEntry;
  /** 문서 번호 */
  number: number;
}

/**
 * @description 번호·속성·라이브 데모·복사 가능한 원문을 묶는 문서 섹션
 * @param props - 카탈로그 항목과 문서 번호
 * @returns 라이브 예제와 구현 원문이 있는 섹션
 * @throws 없음
 */
const DocSection = ({ entry, number }: DocSectionProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */
  const { id, label, description, props: propList, Example, source } = entry;
  const titleId = `${id}-title`;

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <section
      id={id}
      aria-labelledby={titleId}
      tabIndex={-1}
      className="scroll-mt-20 space-y-5 outline-none tablet:scroll-mt-6"
    >
      <div className="flex items-start gap-3 border-b border-line pb-3">
        <span
          aria-hidden="true"
          className="flex size-8 shrink-0 items-center justify-center rounded-md border border-accent-border bg-accent-soft text-xs font-bold text-accent tabular-nums"
        >
          {String(number).padStart(2, '0')}
        </span>
        <h2 id={titleId} className="min-w-0 text-heading font-semibold wrap-break-word break-keep">
          {label}
        </h2>
      </div>
      <p className="text-muted wrap-break-word break-keep">{description}</p>
      <div className="space-y-2">
        <h3 className="text-sm font-semibold text-content">Props 및 사용 계약</h3>
        <dl className="grid min-w-0 gap-x-5 tablet:grid-cols-2 desktop:grid-cols-3">
          {propList.map((propEntry) => (
            <div key={propEntry.name} className="min-w-0 space-y-1 border-b border-line py-3 text-sm">
              <dt className="font-semibold text-accent wrap-anywhere">{propEntry.name}</dt>
              <dd className="inline-block rounded-sm bg-surface-subtle px-1.5 py-0.5 font-mono text-xs text-muted wrap-anywhere">
                {propEntry.type}
              </dd>
              <dd className="text-content wrap-break-word break-keep">{propEntry.description}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="min-w-0 space-y-4 border-t border-line pt-4">
        <h3 className="text-xs font-semibold tracking-normal text-accent">동작 예시</h3>
        <Example />
      </div>
      <CodeBlock source={source} title={label} />
    </section>
  );
};

export type { CatalogEntry };
export { DocSection };
