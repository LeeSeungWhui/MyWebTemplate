/**
 * 파일명: src/lib/form/FormCombobox.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-13
 * 설명: 문자열 후보 필드를 Showcase 콤보박스에 연결하는 폼 어댑터
 */

import {
  firstFieldError,
  useFieldContext,
  useValidationDescription,
  validationDescriptionContext,
} from '@myweb/ui/form';
import type { JSX, Ref } from 'react';
import { Combobox } from '../../components/Combobox.tsx';

/** 콤보박스 어댑터 계약 */
interface FormComboboxProps {
  /** 실제 입력 요소 참조 */
  ref?: Ref<HTMLInputElement>;
  /** 연결 레이블 식별자 */
  id: string;
  /** 화면 레이블 */
  label: string;
  /** 자리 표시 문구 */
  placeholder?: string;
  /** 입력 후보 목록 */
  options: readonly string[];
  /** 입력 비활성 여부 */
  disabled?: boolean;
  /** 현재 검증을 앞서지 않는 서버 안내 */
  serverError?: string;
  /** 호출자 접근성 설명 식별자 */
  'aria-describedby'?: string;
}

/**
 * @description 문자열 후보 값·변경·블러·오류를 Showcase 콤보박스에 연결하는 어댑터
 * @param props - 레이블·후보·비활성·서버 안내
 * @returns 필드 컨텍스트와 연결된 콤보박스
 * @throws 없음
 */
const FormCombobox = ({ ref, ...props }: FormComboboxProps): JSX.Element => {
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
      <Combobox
        id={props.id}
        name={field.name}
        aria-describedby={props['aria-describedby']}
        ref={ref}
        label={props.label}
        placeholder={props.placeholder}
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

export type { FormComboboxProps };
export { FormCombobox };
