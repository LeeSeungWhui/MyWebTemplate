/**
 * 파일명: src/components/Textarea.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 여러 줄 제어 입력
 */

import type { ComponentPropsWithRef } from 'react';
import { FieldFrame, fieldDescription } from './FieldFrame';

type TextareaProps = ComponentPropsWithRef<'textarea'> & {
  onChange?: never;
  id: string;
  label: string;
  value: string;
  error?: string;
  onValueChange: (value: string) => void;
};

/** @description 조합·커서를 유지하는 동기 문자열 변경과 여러 줄 입력 */
function Textarea({ id, label, value, error, onValueChange, ...props }: TextareaProps) {
  return (
    <FieldFrame id={id} label={label} error={error}>
      <textarea
        {...props}
        id={id}
        value={value}
        aria-invalid={error ? true : undefined}
        aria-describedby={fieldDescription(id, error, props['aria-describedby'])}
        className="min-h-[96px] w-full resize-y rounded-md border border-control bg-surface px-3 py-2 text-base text-content shadow-xs transition-colors placeholder:text-muted/70 hover:border-accent/60 focus:border-accent disabled:bg-surface-subtle disabled:opacity-60 aria-invalid:border-danger aria-invalid:bg-danger-soft/30 tablet:text-sm"
        onChange={(event) => onValueChange(event.currentTarget.value)}
      />
    </FieldFrame>
  );
}

export { Textarea };
