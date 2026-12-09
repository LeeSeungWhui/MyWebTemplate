/**
 * 파일명: src/components/Checkbox.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 네이티브 선택 상태 입력
 */

import type { ComponentPropsWithRef } from 'react';

type CheckboxProps = ComponentPropsWithRef<'input'> & {
  type?: never;
  onChange?: never;
  id: string;
  label: string;
  checked: boolean;
  onValueChange: (checked: boolean) => void;
};

/** @description 접근 가능한 레이블과 Space 키를 지원하는 선택 항목 */
function Checkbox({ id, label, checked, onValueChange, ...props }: CheckboxProps) {
  return (
    <label
      htmlFor={id}
      className="relative flex min-h-8 cursor-pointer items-center gap-2 wrap-break-word break-keep has-disabled:cursor-not-allowed"
    >
      <input
        {...props}
        id={id}
        type="checkbox"
        checked={checked}
        className="peer absolute inset-0 size-full opacity-0"
        onChange={(event) => onValueChange(event.currentTarget.checked)}
      />
      <span
        aria-hidden="true"
        className="inline-flex size-5 shrink-0 items-center justify-center rounded-sm border border-control bg-surface transition-colors peer-hover:border-accent peer-checked:border-accent peer-checked:bg-accent peer-focus-visible:outline-2 peer-focus-visible:outline-offset-3 peer-focus-visible:outline-focus peer-disabled:opacity-55 peer-checked:[&>span]:opacity-100"
      >
        <span className="-mt-0.5 h-[9px] w-[5px] rotate-45 border-r-2 border-b-2 border-on-accent opacity-0 motion-safe:transition-opacity" />
      </span>
      <span>{label}</span>
    </label>
  );
}

export { Checkbox };
