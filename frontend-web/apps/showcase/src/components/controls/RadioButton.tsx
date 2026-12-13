/**
 * 파일명: src/components/controls/RadioButton.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-13
 * 설명: 그룹 내 단일 선택을 표시하는 네이티브 라디오
 */

import type { JSX, Ref } from 'react';

/** 라디오 버튼 계약 */
interface RadioButtonProps {
  /** 실제 입력 요소 참조 */
  ref?: Ref<HTMLInputElement>;
  /** 연결 식별자 */
  id?: string;
  /** 그룹 이름 */
  name: string;
  /** 선택 값 */
  value: string;
  /** 표시 레이블 */
  label: string;
  /** 선택 상태 */
  checked: boolean;
  /** 변경 차단 여부 */
  disabled?: boolean;
  /** 잘못된 값 여부 */
  'aria-invalid'?: true;
  /** 접근성 설명 식별자 */
  'aria-describedby'?: string;
  /** 선택 값 변경 처리 */
  onChange: (value: string) => void;
  /** 포커스 이탈 처리 */
  onBlur?: () => void;
}

/**
 * @description 네이티브 방향키와 포커스 동작을 유지하는 선택 버튼
 * @param props - 식별자·그룹·값·상태·변경 처리
 * @returns 네이티브 라디오를 감싼 선택 레이블
 * @throws 없음
 */
const RadioButton = ({
  ref,
  id,
  name,
  value,
  label,
  checked,
  disabled,
  'aria-invalid': ariaInvalid,
  'aria-describedby': describedBy,
  onChange,
  onBlur,
}: RadioButtonProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <label className="relative inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-md border border-control bg-surface px-3.5 py-2 text-sm font-medium text-content shadow-xs transition-colors hover:border-accent/60 hover:bg-surface-subtle has-checked:border-accent has-checked:bg-accent-soft has-checked:font-semibold has-checked:text-accent has-focus-visible:outline-2 has-focus-visible:outline-offset-[0.1875rem] has-focus-visible:outline-focus has-disabled:cursor-not-allowed has-disabled:opacity-55">
      <input
        id={id}
        type="radio"
        name={name}
        aria-invalid={ariaInvalid}
        aria-describedby={describedBy}
        ref={ref}
        value={value}
        checked={checked}
        disabled={disabled}
        onChange={() => onChange(value)}
        onBlur={onBlur}
        className="peer absolute inset-0 size-full opacity-0"
      />
      <span
        aria-hidden="true"
        className="inline-flex size-4 shrink-0 items-center justify-center rounded-full border-2 border-control peer-checked:border-accent peer-checked:after:size-2 peer-checked:after:rounded-full peer-checked:after:bg-accent forced-colors:after:forced-color-adjust-none forced-colors:peer-checked:after:bg-[CanvasText]"
      />
      {label}
    </label>
  );
};

export { RadioButton };
