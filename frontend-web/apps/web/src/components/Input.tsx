/**
 * 파일명: src/components/Input.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 레이블과 오류를 연결하는 공용 제어 입력
 */

import { type ComponentPropsWithRef, useRef } from 'react';
import { FieldFrame, fieldDescription } from './FieldFrame';

const IME_ENTER_FOLLOWUP_MS = 80;

type InputProps = ComponentPropsWithRef<'input'> & {
  onChange?: never;
  id: string;
  label: string;
  value: string;
  error?: string;
  onValueChange: (value: string) => void;
};

/** @description IME 확정 Enter의 중복 제출을 막는 레이블·오류 연결 제어 입력 */
function Input({
  id,
  label,
  value,
  error,
  onValueChange,
  onCompositionEnd,
  onKeyDown,
  onKeyUp,
  className,
  ...props
}: InputProps) {
  const imeEnterPendingRef = useRef(false);
  const imeEnterCommitAtRef = useRef(-Infinity);

  return (
    <FieldFrame id={id} label={label} error={error}>
      <input
        {...props}
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={fieldDescription(id, error, props['aria-describedby'])}
        className={`min-h-10 w-full min-w-0 rounded-md border border-control bg-surface px-3 py-2 text-base text-content shadow-xs transition-colors placeholder:text-muted/70 hover:border-accent/60 focus:border-accent disabled:bg-surface-subtle disabled:opacity-60 aria-invalid:border-danger aria-invalid:bg-danger-soft/30 tablet:text-sm ${className ?? ''}`}
        value={value}
        onChange={(event) => onValueChange(event.currentTarget.value)}
        onCompositionEnd={(event) => {
          if (imeEnterPendingRef.current) {
            imeEnterPendingRef.current = false;
            // Use handler time because X11 key timestamps can precede compositionend.
            imeEnterCommitAtRef.current = performance.now();
          }
          onCompositionEnd?.(event);
        }}
        onKeyDown={(event) => {
          const { code, key } = event;
          const { isComposing, keyCode } = event.nativeEvent;
          if ((key === 'Process' || key === 'Enter') && (isComposing || keyCode === 229)) {
            if (code === 'Enter' && keyCode === 229) {
              // Linux/Windows (Process/229) and macOS Chrome (Enter/229) emit 229 before compositionend.
              imeEnterPendingRef.current = true;
            }
            if (key === 'Enter') event.preventDefault();
          } else {
            imeEnterPendingRef.current = false;
            if (key === 'Enter') {
              const elapsed = performance.now() - imeEnterCommitAtRef.current;
              if (elapsed >= 0 && elapsed < IME_ENTER_FOLLOWUP_MS) {
                event.preventDefault();
                imeEnterCommitAtRef.current = -Infinity;
              }
            }
          }
          onKeyDown?.(event);
        }}
        onKeyUp={(event) => {
          if (event.code === 'Enter') {
            imeEnterPendingRef.current = false;
          }
          onKeyUp?.(event);
        }}
      />
    </FieldFrame>
  );
}

export type { InputProps };
export { Input };
