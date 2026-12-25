/**
 * 파일명: src/components/Switch.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 이진 토글 입력
 */

import type { InputHTMLAttributes, JSX, Ref } from 'react';

/** 이진 토글 계약 */
interface SwitchProps extends InputHTMLAttributes<HTMLInputElement> {
  /** 타입 재정의 방지 */
  type?: never;
  /** 역할 재정의 방지 */
  role?: never;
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
  /** 현재 켜짐 여부 */
  checked: boolean;
  /** 상태 변경 처리 */
  onValueChange: (checked: boolean) => void;
}

/**
 * @description 이진 상태와 색상 외 위치 변화로 현재 상태 표시
 * @param props - 레이블·상태·변경 처리
 * @returns 레이블과 연결된 스위치
 * @throws 없음
 */
const Switch = ({ id, label, checked, onValueChange, ref, className, ...props }: SwitchProps): JSX.Element => {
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
      className={`flex min-h-8 cursor-pointer items-center gap-2 wrap-break-word break-keep has-disabled:cursor-not-allowed ${className ?? ''}`}
    >
      <input
        {...props}
        id={id}
        type="checkbox"
        role="switch"
        aria-checked={checked}
        checked={checked}
        ref={ref}
        onChange={(event) => onValueChange(event.currentTarget.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border border-control bg-surface-subtle p-0.5 transition-colors duration-200 peer-checked:border-accent peer-checked:bg-accent peer-focus-visible:outline-2 peer-focus-visible:outline-offset-[0.1875rem] peer-focus-visible:outline-focus peer-disabled:opacity-55 peer-checked:[&>span]:translate-x-5 peer-checked:[&>span]:bg-on-accent"
      >
        <span className="block size-[1.125rem] shrink-0 rounded-full bg-content shadow-sm motion-safe:transition-transform motion-safe:duration-200 forced-colors:bg-[CanvasText]! forced-colors:forced-color-adjust-none" />
      </span>
      <span>{label}</span>
    </label>
  );
};

export type { SwitchProps };
export { Switch };
