/**
 * 파일명: src/lib/form/FormTimeInput.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-13
 * 설명: 문자열 시간 필드를 Showcase 시간 입력에 연결하는 폼 어댑터
 */

import {
  firstFieldError,
  useFieldContext,
  useValidationDescription,
  validationDescriptionContext,
} from '@myweb/ui/form';
import type { JSX, Ref } from 'react';
import { TimeInput } from '../../components/TimeInput.tsx';

/** 시간 입력 어댑터 계약 */
interface FormTimeInputProps {
  /** 실제 입력 요소 참조 */
  ref?: Ref<HTMLInputElement>;
  /** 연결 레이블 식별자 */
  id: string;
  /** 화면 레이블 */
  label: string;
  /** 입력 비활성 여부 */
  disabled?: boolean;
  /** 현재 검증을 앞서지 않는 서버 안내 */
  serverError?: string;
  /** 호출자 접근성 설명 식별자 */
  'aria-describedby'?: string;
}

/**
 * @description 문자열 시간 값·변경·블러·오류를 Showcase 시간 입력에 연결하는 어댑터
 * @param props - 레이블·비활성·서버 안내
 * @returns 필드 컨텍스트와 연결된 시간 입력
 * @throws 없음
 */
const FormTimeInput = ({ ref, ...props }: FormTimeInputProps): JSX.Element => {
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
      <TimeInput
        id={props.id}
        name={field.name}
        aria-describedby={props['aria-describedby']}
        ref={ref}
        label={props.label}
        disabled={props.disabled}
        value={field.state.value}
        error={firstFieldError(field.state.meta.errors) ?? props.serverError}
        onValueChange={field.handleChange}
        onBlur={fieldValidation.onBlur}
      />
    </validationDescriptionContext.Provider>
  );
};

export type { FormTimeInputProps };
export { FormTimeInput };
