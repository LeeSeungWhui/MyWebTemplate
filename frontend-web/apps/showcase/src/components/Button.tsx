/**
 * 파일명: src/components/Button.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 폼 제출과 화면 작업에 쓰는 공용 버튼
 */

import type { ComponentPropsWithRef } from 'react';

type ButtonProps = ComponentPropsWithRef<'button'> & {
  type: 'button' | 'submit' | 'reset';
  tone?: 'primary' | 'secondary';
};

/** @description 명시적인 폼 동작과 대기 중 비활성 처리 */
function Button({ children, type, tone = 'primary', className, ...props }: ButtonProps) {
  return (
    <button
      {...props}
      type={type}
      data-tone={tone}
      className={`min-h-11 rounded-md border border-transparent bg-accent px-4 py-2 font-medium text-on-accent hover:bg-accent-hover disabled:opacity-60 data-[tone=secondary]:border-control data-[tone=secondary]:bg-surface data-[tone=secondary]:text-content data-[tone=secondary]:hover:text-accent aria-pressed:border-accent aria-pressed:text-accent ${className ?? ''}`}
    >
      {children}
    </button>
  );
}

export type { ButtonProps };
export { Button };
