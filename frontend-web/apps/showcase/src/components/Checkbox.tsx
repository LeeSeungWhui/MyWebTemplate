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
    <label htmlFor={id} className="flex min-h-8 items-center gap-2 wrap-break-word break-keep">
      <input
        {...props}
        id={id}
        type="checkbox"
        checked={checked}
        className="size-5 shrink-0 accent-accent"
        onChange={(event) => onValueChange(event.currentTarget.checked)}
      />
      <span>{label}</span>
    </label>
  );
}

export { Checkbox };
