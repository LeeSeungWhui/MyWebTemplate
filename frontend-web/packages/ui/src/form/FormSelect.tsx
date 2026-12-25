/**
 * 파일명: src/form/FormSelect.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 단일 선택 필드 컨텍스트를 공용 선택 입력에 연결하는 폼 어댑터
 */

import type { JSX, Ref } from 'react';
import { Select, type SelectOption } from '../components/Select.tsx';
import { validationDescriptionContext } from '../components/validationDescriptionContext.ts';
import { firstFieldError } from './firstFieldError.ts';
import { useFieldContext } from './formContexts.ts';
import { useValidationDescription } from './useValidationDescription.ts';

/** 단일 선택 어댑터 계약 */
interface FormSelectProps {
  /** 실제 입력 요소 참조 */
  ref?: Ref<HTMLSelectElement>;
  /** 연결 레이블 식별자 */
  id: string;
  /** 화면 레이블 */
  label: string;
  /** 표시할 선택 항목 */
  options: readonly SelectOption[];
  /** 입력 비활성 여부 */
  disabled?: boolean;
  /** 현재 검증을 앞서지 않는 서버 안내 */
  serverError?: string;
  /** 호출자 접근성 설명 식별자 */
  'aria-describedby'?: string;
}

/**
 * @description 문자열 선택 필드와 항목·오류를 공용 선택 입력에 연결하는 어댑터
 * @param props - 레이블·선택 항목·서버 안내
 * @returns 필드 컨텍스트와 연결된 선택 입력
 * @throws 없음
 */
const FormSelect = ({ ref, ...props }: FormSelectProps): JSX.Element => {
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
      <Select
        id={props.id}
        name={field.name}
        aria-describedby={props['aria-describedby']}
        ref={ref}
        label={props.label}
        options={props.options}
        disabled={props.disabled}
        value={field.state.value}
        error={firstFieldError(field.state.meta.errors) ?? props.serverError}
        onValueChange={field.handleChange}
        onBlur={fieldValidation.onBlur}
      />
    </validationDescriptionContext.Provider>
  );
};

export type { FormSelectProps };
export { FormSelect };
