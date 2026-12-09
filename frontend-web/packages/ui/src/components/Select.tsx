/**
 * 파일명: src/components/Select.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 네이티브 키보드 선택 입력
 */

import type { ComponentPropsWithRef } from 'react';
import { FieldFrame, fieldDescription } from './FieldFrame';

type SelectOption = { value: string; label: string; disabled?: boolean };
type SelectProps = ComponentPropsWithRef<'select'> & {
  children?: never;
  multiple?: false;
  onChange?: never;
  id: string;
  label: string;
  value: string;
  error?: string;
  options: readonly SelectOption[];
  onValueChange: (value: string) => void;
};

/** @description 레이블, 비활성 옵션 및 네이티브 방향키·문자 탐색 지원 */
function Select({ id, label, value, error, options, onValueChange, ...props }: SelectProps) {
  return (
    <FieldFrame id={id} label={label} error={error}>
      <div className="relative">
        <select
          {...props}
          id={id}
          value={value}
          aria-invalid={error ? true : undefined}
          aria-describedby={fieldDescription(id, error, props['aria-describedby'])}
          className="min-h-10 w-full appearance-none rounded-md border border-control bg-surface py-2 pr-9 pl-3 text-base text-content shadow-xs transition-colors hover:border-accent/60 focus:border-accent disabled:bg-surface-subtle disabled:opacity-60 aria-invalid:border-danger aria-invalid:bg-danger-soft/30 tablet:text-sm"
          onChange={(event) => onValueChange(event.currentTarget.value)}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value} disabled={option.disabled}>
              {option.label}
            </option>
          ))}
        </select>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 right-3 -mt-0.5 size-2 -translate-y-1/2 rotate-45 border-r-2 border-b-2 border-muted"
        />
      </div>
    </FieldFrame>
  );
}

export { Select };
