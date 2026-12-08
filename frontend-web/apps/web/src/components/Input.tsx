/**
 * 파일명: src/components/Input.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 레이블과 오류를 연결하는 공용 제어 입력
 */

import type { ComponentPropsWithRef } from 'react';
import { FieldFrame, fieldDescription } from './FieldFrame';

type InputProps = ComponentPropsWithRef<'input'> & {
  onChange?: never;
  id: string;
  label: string;
  value: string;
  error?: string;
  onValueChange: (value: string) => void;
};

/** @description 조합 중 Enter 제출을 막는 레이블·오류 연결 제어 입력 */
function Input({
  id,
  label,
  value,
  error,
  onValueChange,
  onKeyDown,
  className,
  ...props
}: InputProps) {
  return (
    <FieldFrame id={id} label={label} error={error}>
      <input
        {...props}
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={fieldDescription(id, error, props['aria-describedby'])}
        className={`min-h-11 w-full min-w-0 rounded-md border border-control bg-surface px-3 py-2 text-content aria-invalid:border-danger ${className ?? ''}`}
        value={value}
        onChange={(event) => onValueChange(event.currentTarget.value)}
        onKeyDown={(event) => {
          const { isComposing, keyCode } = event.nativeEvent;
          if (event.key === 'Enter' && (isComposing || keyCode === 229)) event.preventDefault();
          onKeyDown?.(event);
        }}
      />
    </FieldFrame>
  );
}

export type { InputProps };
export { Input };
