/**
 * 파일명: src/components/Button.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 크기, 강조 및 처리 상태를 제공하는 공용 버튼
 */

import type { ComponentPropsWithRef } from 'react';

interface ButtonStyleOptions {
  tone?: 'primary' | 'secondary' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

type ButtonProps = ComponentPropsWithRef<'button'> &
  ButtonStyleOptions & {
    type: 'button' | 'submit' | 'reset';
    loading?: boolean;
  };

const toneStyles = {
  primary: 'border-transparent bg-accent text-on-accent shadow-xs hover:bg-accent-hover',
  secondary:
    'border-control bg-surface text-content shadow-xs hover:border-accent/60 hover:bg-surface-subtle hover:text-accent aria-pressed:border-accent aria-pressed:bg-accent-soft aria-pressed:font-semibold aria-pressed:text-accent',
  danger: 'border-transparent bg-danger text-on-accent shadow-xs hover:bg-danger/90',
};

const sizeStyles = {
  sm: 'min-h-9 px-3 py-1.5 text-sm',
  md: 'min-h-10 px-4 py-2 text-sm',
  lg: 'min-h-12 px-6 py-2.5 text-base',
};

/** @description 네이티브 버튼과 링크에서 공유하는 버튼 클래스 조합 */
function buttonClassName({
  tone = 'primary',
  size = 'md',
  className,
}: ButtonStyleOptions = {}): string {
  return `inline-flex items-center justify-center gap-2 rounded-md border font-medium transition-colors duration-150 disabled:opacity-55 ${toneStyles[tone]} ${sizeStyles[size]} ${className ?? ''}`;
}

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
      className={buttonClassName({ tone, size, className })}
    >
      {loading ? '처리 중' : children}
    </button>
  );
}

export type { ButtonProps };
export { Button, buttonClassName };
