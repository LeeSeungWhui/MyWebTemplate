/**
 * 파일명: src/components/Input.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 레이블과 오류를 연결하는 공용 제어 입력
 */

import { type ComponentPropsWithRef, useRef } from 'react';
import { FieldFrame, fieldDescription } from './FieldFrame';

const COMPOSITION_ENTER_GRACE_MS = 80;

type InputProps = ComponentPropsWithRef<'input'> & {
  onChange?: never;
  id: string;
  label: string;
  value: string;
  error?: string;
  onValueChange: (value: string) => void;
};

/** @description 한글 조합 중과 직후의 Enter 제출을 막는 레이블·오류 연결 제어 입력 */
function Input({
  id,
  label,
  value,
  error,
  onValueChange,
  onCompositionEnd,
  onKeyDown,
  className,
  ...props
}: InputProps) {
  const compositionEndAtRef = useRef(-Infinity);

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
        onCompositionEnd={(event) => {
          compositionEndAtRef.current = performance.now();
          onCompositionEnd?.(event);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            const { isComposing, keyCode } = event.nativeEvent;
            // X11 can timestamp the commit Enter before compositionend; use handler time.
            const elapsed = performance.now() - compositionEndAtRef.current;
            const justCommitted = elapsed >= 0 && elapsed < COMPOSITION_ENTER_GRACE_MS;
            if (isComposing || keyCode === 229 || justCommitted) {
              event.preventDefault();
              compositionEndAtRef.current = -Infinity;
            }
          }
          onKeyDown?.(event);
        }}
      />
    </FieldFrame>
  );
}

export type { InputProps };
export { Input };
