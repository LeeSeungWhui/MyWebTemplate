/**
 * 파일명: src/components/Button.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 크기, 강조 및 처리 상태를 제공하는 공용 버튼
 */

import type { ButtonHTMLAttributes, JSX, Ref } from 'react';
import { buttonClassName } from './buttonClassName.ts';

/** 버튼 동작과 표시 계약 */
interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** 폼 안에서의 동작 종류 */
  type: 'button' | 'submit' | 'reset';
  /** 네이티브 버튼 요소 참조 */
  ref?: Ref<HTMLButtonElement>;
  /** 강조 색상 */
  tone?: 'primary' | 'secondary' | 'danger' | 'link' | 'choice';
  /** 높이와 글자 크기 */
  size?: 'sm' | 'md' | 'lg' | 'segment';
  /** 처리 중 중복 클릭 차단 여부 */
  loading?: boolean;
}

/**
 * @description 명시적인 폼 동작과 처리 중 중복 클릭 차단
 * @param props - 버튼 동작과 표시 계약
 * @returns 네이티브 버튼 요소
 * @throws 없음
 */
const Button = ({
  type,
  ref,
  tone = 'primary',
  size = 'md',
  loading = false,
  disabled,
  className,
  children,
  ...props
}: ButtonProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <button
      {...props}
      type={type}
      aria-busy={loading ? true : props['aria-busy']}
      ref={ref}
      disabled={disabled || loading}
      className={buttonClassName({ tone, size, className })}
      data-tone={tone}
      data-size={size}
    >
      {loading ? '처리 중' : children}
    </button>
  );
};

export type { ButtonProps };
export { Button };
