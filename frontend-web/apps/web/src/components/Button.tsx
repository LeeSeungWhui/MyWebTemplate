/**
 * 파일명: src/components/Button.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 크기, 강조 및 처리 상태를 제공하는 공용 버튼
 */

import type { ComponentPropsWithRef } from 'react';

type ButtonProps = ComponentPropsWithRef<'button'> & {
  type: 'button' | 'submit' | 'reset';
  tone?: 'primary' | 'secondary' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
};

/** @description 명시적인 폼 동작과 처리 중 중복 클릭 차단 */
function Button({
  children,
  type,
  tone = 'primary',
  size = 'md',
  loading = false,
  disabled,
  className,
  ...props
}: ButtonProps) {
  return (
    <button
      {...props}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading ? true : props['aria-busy']}
      data-tone={tone}
      data-size={size}
      className={`min-h-11 rounded-md border border-transparent bg-accent px-4 py-2 font-medium text-on-accent hover:bg-accent-hover disabled:opacity-60 data-[size=sm]:min-h-9 data-[size=sm]:px-3 data-[size=sm]:py-1 data-[size=sm]:text-sm data-[size=lg]:min-h-12 data-[size=lg]:px-6 data-[size=lg]:py-3 data-[tone=secondary]:border-control data-[tone=secondary]:bg-surface data-[tone=secondary]:text-content data-[tone=secondary]:hover:text-accent data-[tone=danger]:bg-danger data-[tone=danger]:text-on-accent data-[tone=danger]:hover:bg-danger/90 aria-pressed:border-accent aria-pressed:text-accent ${className ?? ''}`}
    >
      {loading ? '처리 중' : children}
    </button>
  );
}

export type { ButtonProps };
export { Button };
