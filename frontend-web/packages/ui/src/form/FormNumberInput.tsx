/**
 * 파일명: src/form/FormNumberInput.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 숫자 초안 문자열을 유지하는 공용 숫자 입력 폼 어댑터
 */

import type { JSX, Ref } from 'react';
import { NumberInput } from '../components/NumberInput.tsx';
import { validationDescriptionContext } from '../components/validationDescriptionContext.ts';
import { firstFieldError } from './firstFieldError.ts';
import { useFieldContext } from './formContexts.ts';
import { useValidationDescription } from './useValidationDescription.ts';

/** 숫자 입력 어댑터 계약 */
interface FormNumberInputProps {
  /** 실제 입력 요소 참조 */
  ref?: Ref<HTMLInputElement>;
  /** 연결 레이블 식별자 */
  id: string;
  /** 화면 레이블 */
  label: string;
  /** 허용 최솟값 */
  min?: number;
  /** 허용 최댓값 */
  max?: number;
  /** 증가 단위 */
  step?: number | 'any';
  /** 자리 표시 문구 */
  placeholder?: string;
  /** 입력 비활성 여부 */
  disabled?: boolean;
  /** 현재 검증을 앞서지 않는 서버 안내 */
  serverError?: string;
  /** 호출자 접근성 설명 식별자 */
  'aria-describedby'?: string;
}

/**
 * @description 문자열 숫자 초안과 필드 상태를 공용 숫자 입력에 연결하는 어댑터
 * @param props - 레이블·범위·서버 안내
 * @returns 필드 컨텍스트와 연결된 숫자 입력
 * @throws 없음
 */
const FormNumberInput = ({ ref, ...props }: FormNumberInputProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */
  const field = useFieldContext<string>();

  /* 4. 커스텀 훅 ================================================================================================================== */
  const fieldValidation = useValidationDescription(field);

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <validationDescriptionContext.Provider value={fieldValidation.isDescriptionOnly}>
      <NumberInput
        id={props.id}
        name={field.name}
        aria-describedby={props['aria-describedby']}
        ref={ref}
        label={props.label}
        min={props.min}
        max={props.max}
        step={props.step}
        placeholder={props.placeholder}
        disabled={props.disabled}
        value={field.state.value}
        error={firstFieldError(field.state.meta.errors) ?? props.serverError}
        onValueChange={field.handleChange}
        onBlur={fieldValidation.onBlur}
      />
    </validationDescriptionContext.Provider>
  );
};

export type { FormNumberInputProps };
export { FormNumberInput };
