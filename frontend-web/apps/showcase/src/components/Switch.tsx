/**
 * 파일명: src/components/Switch.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 이진 토글 입력
 */

import type { ComponentPropsWithRef } from 'react';

type SwitchProps = ComponentPropsWithRef<'input'> & {
  type?: never;
  role?: never;
  onChange?: never;
  id: string;
  label: string;
  checked: boolean;
  onValueChange: (checked: boolean) => void;
};

/** @description 이진 상태와 색상 외 위치 변화로 현재 상태 표시 */
function Switch({ id, label, checked, onValueChange, ...props }: SwitchProps) {
  return (
    <label htmlFor={id} className="flex min-h-8 items-center gap-2 wrap-break-word break-keep">
      <input
        {...props}
        id={id}
        type="checkbox"
        role="switch"
        aria-checked={checked}
        checked={checked}
        className="peer sr-only"
        onChange={(event) => onValueChange(event.currentTarget.checked)}
      />
      <span
        aria-hidden="true"
        className="flex h-6 w-11 shrink-0 items-center rounded-full border border-control bg-page p-0.5 peer-checked:justify-end peer-checked:bg-accent peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-3 peer-focus-visible:outline-accent peer-disabled:opacity-60"
      >
        <span className="size-4 rounded-full border border-control bg-surface" />
      </span>
      <span>{label}</span>
    </label>
  );
}

export { Switch };
