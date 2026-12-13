/**
 * 파일명: src/components/CheckButton.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-13
 * 설명: 눌림 상태를 안내하는 복수 선택 버튼
 */

import { Button } from '@myweb/ui/Button';
import type { JSX, ReactNode, Ref } from 'react';

/** 눌림 상태 버튼 계약 */
interface CheckButtonProps {
  /** 실제 입력 요소 참조 */
  ref?: Ref<HTMLButtonElement>;
  /** 연결 식별자 */
  id?: string;
  /** 폼 필드 이름 */
  name?: string;
  /** 버튼 레이블 */
  label: ReactNode;
  /** 눌림 상태 */
  checked: boolean;
  /** 변경 차단 여부 */
  disabled?: boolean;
  /** 잘못된 값 여부 */
  'aria-invalid'?: true;
  /** 접근성 설명 식별자 */
  'aria-describedby'?: string;
  /** 다음 눌림 상태 처리 */
  onChange: (checked: boolean) => void;
  /** 포커스 이탈 처리 */
  onBlur?: () => void;
}

/**
 * @description Space·Enter로 전환할 수 있는 눌림 상태 버튼
 * @param props - 식별자·레이블·상태·변경 처리
 * @returns 사각 표시와 aria-pressed를 가진 버튼
 * @throws 없음
 */
const CheckButton = ({
  ref,
  id,
  name,
  label,
  checked,
  disabled,
  'aria-invalid': ariaInvalid,
  'aria-describedby': describedBy,
  onChange,
  onBlur,
}: CheckButtonProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <Button
      id={id}
      name={name}
      type="button"
      aria-pressed={checked}
      aria-invalid={ariaInvalid}
      aria-describedby={describedBy}
      ref={ref}
      disabled={disabled}
      tone={checked ? 'primary' : 'secondary'}
      onBlur={onBlur}
      onClick={() => onChange(!checked)}
    >
      <span
        aria-hidden="true"
        className={`grid size-3.5 shrink-0 place-items-center rounded-[0.1875rem] border border-current ${checked ? 'after:h-2 after:w-1 after:-translate-y-[0.0625rem] after:rotate-45 after:border-r-2 after:border-b-2 after:border-current' : ''}`}
      />
      {label}
    </Button>
  );
};

export { CheckButton };
