/**
 * 파일명: src/lib/form/FormRadiobox.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-13
 * 설명: 문자열 단일 선택 필드를 Showcase 라디오 그룹에 연결하는 폼 어댑터
 */

import {
  firstFieldError,
  useFieldContext,
  useValidationDescription,
  validationDescriptionContext,
} from '@myweb/ui/form';
import type { JSX, Ref } from 'react';
import { Radiobox } from '../../components/Radiobox.tsx';

/** 라디오 항목 계약 */
interface FormRadioboxOption {
  /** 제출 값 */
  value: string;
  /** 표시 문구 */
  label: string;
  /** 선택 비활성 여부 */
  disabled?: boolean;
}

/** 라디오 그룹 어댑터 계약 */
interface FormRadioboxProps {
  /** 실제 입력 요소 참조 */
  ref?: Ref<HTMLInputElement>;
  /** 연결 레이블 식별자 */
  id: string;
  /** 화면 레이블 */
  label: string;
  /** 표시할 선택 항목 */
  options: readonly FormRadioboxOption[];
  /** 현재 검증을 앞서지 않는 서버 안내 */
  serverError?: string;
  /** 호출자 접근성 설명 식별자 */
  'aria-describedby'?: string;
}

/**
 * @description 문자열 선택 값·변경·블러·오류를 Showcase 라디오 그룹에 연결하는 어댑터
 * @param props - 레이블·선택 항목·서버 안내
 * @returns 필드 컨텍스트와 연결된 라디오 그룹
 * @throws 없음
 */
const FormRadiobox = ({ ref, ...props }: FormRadioboxProps): JSX.Element => {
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
      <Radiobox
        id={props.id}
        name={field.name}
        ref={ref}
        label={props.label}
        options={props.options}
        value={field.state.value}
        error={firstFieldError(field.state.meta.errors) ?? props.serverError}
        describedBy={props['aria-describedby']}
        onChange={field.handleChange}
        onBlur={fieldValidation.onBlur}
      />
    </validationDescriptionContext.Provider>
  );
};

export type { FormRadioboxOption, FormRadioboxProps };
export { FormRadiobox };
