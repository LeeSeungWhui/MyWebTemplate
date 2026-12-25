/**
 * 파일명: src/components/Checkbox.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 네이티브 선택 상태 입력
 */

import type { InputHTMLAttributes, JSX, Ref } from 'react';

/** 선택 입력 계약 */
interface CheckboxProps extends InputHTMLAttributes<HTMLInputElement> {
  /** 타입 재정의 방지 */
  type?: never;
  /** 직접 change 이벤트 사용 금지 */
  onChange?: never;
  /** 네이티브 입력 요소 참조 */
  ref?: Ref<HTMLInputElement>;
  /** 연결 레이블 식별자 */
  id: string;
  /** 화면 레이블 */
  label: string;
  /** 숨긴 입력이 아니라 표시와 레이블을 감싼 영역에 더할 클래스 */
  className?: string;
  /** 선택 여부 */
  checked: boolean;
  /** 선택 변경 처리 */
  onValueChange: (checked: boolean) => void;
}

/**
 * @description 접근 가능한 레이블과 Space 키를 지원하는 선택 항목
 * @param props - 레이블·선택 여부·변경 처리
 * @returns 레이블과 연결된 체크박스
 * @throws 없음
 */
const Checkbox = ({ id, label, checked, onValueChange, ref, className, ...props }: CheckboxProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <label
      htmlFor={id}
      className={`relative flex min-h-8 cursor-pointer items-center gap-2 wrap-break-word break-keep has-disabled:cursor-not-allowed ${className ?? ''}`}
    >
      <input
        {...props}
        id={id}
        type="checkbox"
        checked={checked}
        ref={ref}
        onChange={(event) => onValueChange(event.currentTarget.checked)}
        className="peer absolute inset-0 size-full opacity-0"
      />
      <span
        aria-hidden="true"
        className="inline-flex size-5 shrink-0 items-center justify-center rounded-sm border border-control bg-surface transition-colors peer-hover:border-accent peer-checked:border-accent peer-checked:bg-accent peer-focus-visible:outline-2 peer-focus-visible:outline-offset-[0.1875rem] peer-focus-visible:outline-focus peer-disabled:opacity-55 peer-checked:[&>span]:opacity-100"
      >
        <span className="-mt-0.5 h-[0.5625rem] w-[0.3125rem] rotate-45 border-r-2 border-b-2 border-on-accent opacity-0 motion-safe:transition-opacity" />
      </span>
      <span>{label}</span>
    </label>
  );
};

export type { CheckboxProps };
export { Checkbox };
