/**
 * 파일명: src/features/catalog/DocSection.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 컴포넌트 문서 설명·Props 카드·실행 예제의 공통 래퍼
 */

import type { ComponentType } from 'react';
import { CodeBlock } from './CodeBlock';

type PropEntry = readonly [name: string, type: string, description: string];
type CatalogEntry = {
  id: string;
  label: string;
  description: string;
  props: readonly PropEntry[];
  Example: ComponentType;
  source: string;
};

/** @description 번호·속성·라이브 데모·복사 가능한 원문을 묶는 문서 섹션 */
function DocSection({ entry, number }: { entry: CatalogEntry; number: number }) {
  const { id, label, description, props, Example, source } = entry;
  const titleId = `${id}-title`;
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
        <dl className="grid min-w-0 gap-2 tablet:grid-cols-2 desktop:grid-cols-3">
          {props.map(([name, type, detail]) => (
            <div
              key={name}
              className="min-w-0 space-y-1 rounded-lg border border-line bg-surface p-3.5 text-sm shadow-xs"
            >
              <dt className="font-semibold text-accent wrap-anywhere">{name}</dt>
              <dd className="inline-block rounded-sm bg-surface-subtle px-1.5 py-0.5 font-mono text-xs text-muted wrap-anywhere">
                {type}
              </dd>
              <dd className="text-content wrap-break-word break-keep">{detail}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="min-w-0 rounded-lg border border-line bg-page">
        <h3 className="rounded-t-[11px] border-b border-line bg-surface-subtle px-4 py-2 text-xs font-semibold tracking-wide text-accent">
          동작 예시
        </h3>
        <div className="p-5">
          <Example />
        </div>
      </div>
      <CodeBlock source={source} title={label} />
    </section>
  );
}

export type { CatalogEntry };
export { DocSection };
