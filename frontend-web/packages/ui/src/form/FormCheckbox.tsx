/**
 * 파일명: src/form/FormCheckbox.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-13
 * 설명: 불리언 필드 컨텍스트를 공용 체크박스에 연결하는 폼 어댑터
 */

import type { JSX, Ref } from 'react';
import { Checkbox } from '../components/Checkbox.tsx';
import { fieldDescription } from '../components/fieldDescription.ts';
import { firstFieldError } from './firstFieldError.ts';
import { useFieldContext } from './useAppForm.ts';
import { useValidationDescription } from './useValidationDescription.ts';

/** 불리언 체크박스 어댑터 계약 */
interface FormCheckboxProps {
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
 * @description 불리언 필드 값·변경·블러·오류를 공용 체크박스에 연결하는 어댑터
 * @param props - 레이블·비활성·서버 안내
 * @returns 필드 컨텍스트와 오류 안내가 연결된 체크박스
 * @throws 없음
 */
const FormCheckbox = ({ ref, ...props }: FormCheckboxProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */
  const field = useFieldContext<boolean>();
  const errorMessage = firstFieldError(field.state.meta.errors) ?? props.serverError;

  /* 4. 커스텀 훅 ================================================================================================================== */
  const fieldValidation = useValidationDescription(field);

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <div className="grid min-w-0 gap-1.5">
      <Checkbox
        id={props.id}
        name={field.name}
        aria-invalid={errorMessage ? true : undefined}
        aria-describedby={fieldDescription(props.id, errorMessage, props['aria-describedby'])}
        ref={ref}
        label={props.label}
        checked={field.state.value}
        disabled={props.disabled}
        onValueChange={field.handleChange}
        onBlur={fieldValidation.onBlur}
      />
      {errorMessage && (
        <p
          id={`${props.id}-error`}
          role={fieldValidation.isDescriptionOnly ? undefined : 'alert'}
          hidden={fieldValidation.isDescriptionOnly}
          className={
            fieldValidation.isDescriptionOnly
              ? 'hidden'
              : 'flex items-center gap-1.5 text-xs font-medium text-danger wrap-break-word break-keep'
          }
        >
          <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-current" />
          {errorMessage}
        </p>
      )}
    </div>
  );
};

export type { FormCheckboxProps };
export { FormCheckbox };
