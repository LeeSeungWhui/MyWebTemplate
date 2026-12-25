/**
 * 파일명: src/form/FormInput.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 문자열 필드 컨텍스트를 공용 입력에 연결하는 폼 어댑터
 */

import type { JSX, Ref } from 'react';
import { Input } from '../components/Input.tsx';
import { validationDescriptionContext } from '../components/validationDescriptionContext.ts';
import { firstFieldError } from './firstFieldError.ts';
import { useFieldContext } from './formContexts.ts';
import { useValidationDescription } from './useValidationDescription.ts';

/** 문자열 입력 어댑터 계약 */
interface FormInputProps {
  /** 실제 입력 요소 참조 */
  ref?: Ref<HTMLInputElement>;
  /** 연결 레이블 식별자 */
  id: string;
  /** 화면 레이블 */
  label: string;
  /** 입력 타입 */
  type?: 'text' | 'email' | 'password' | 'search' | 'tel';
  /** 화면 키보드 종류 */
  inputMode?: 'numeric' | 'decimal';
  /** 자동 완성 힌트 */
  autoComplete?: string;
  /** 최대 입력 길이 */
  maxLength?: number;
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
 * @description 문자열 필드 값·변경·블러·오류를 공용 입력에 연결하는 어댑터
 * @param props - 레이블·입력 속성·서버 안내
 * @returns 필드 컨텍스트와 연결된 입력
 * @throws 없음
 */
const FormInput = ({ ref, ...props }: FormInputProps): JSX.Element => {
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
      <Input
        id={props.id}
        type={props.type}
        inputMode={props.inputMode}
        name={field.name}
        aria-describedby={props['aria-describedby']}
        ref={ref}
        label={props.label}
        autoComplete={props.autoComplete}
        maxLength={props.maxLength}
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

export type { FormInputProps };
export { FormInput };
