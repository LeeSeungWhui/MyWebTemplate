/**
 * 파일명: src/components/FieldFrame.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 공통 입력 레이블 및 오류 연결
 */

import type { ReactNode } from 'react';

type FieldFrameProps = { id: string; label: string; error?: string; children: ReactNode };

/** @description 입력에 연결된 레이블 및 오류 안내 영역 */
function FieldFrame({ id, label, error, children }: FieldFrameProps) {
  return (
    <div className="grid min-w-0 gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-content wrap-break-word break-keep">
        {label}
      </label>
      {children}
      {error && (
        <p
          id={`${id}-error`}
          role="alert"
          className="flex items-center gap-1.5 text-xs font-medium text-danger wrap-break-word break-keep"
        >
          <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-current" />
          {error}
        </p>
      )}
    </div>
  );
}

/** @description 호출자 안내와 필드 오류를 함께 가리키는 접근성 설명 ID */
function fieldDescription(id: string, error?: string, description?: string): string | undefined {
  if (!error) return description;
  return description ? `${description} ${id}-error` : `${id}-error`;
}

export { FieldFrame, fieldDescription };
