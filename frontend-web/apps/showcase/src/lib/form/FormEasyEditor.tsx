/**
 * 파일명: src/lib/form/FormEasyEditor.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-13
 * 설명: 문자열 편집 필드를 Showcase 리치 편집기에 연결하는 폼 어댑터
 */

import {
  firstFieldError,
  useFieldContext,
  useValidationDescription,
  validationDescriptionContext,
} from '@myweb/ui/form';
import type { JSX, Ref } from 'react';
import { EasyEditor } from '../../components/EasyEditor.tsx';

/** 편집기 어댑터 계약 */
interface FormEasyEditorProps {
  /** 실제 입력 요소 참조 */
  ref?: Ref<HTMLTextAreaElement>;
  /** 연결 레이블 식별자 */
  id: string;
  /** 화면 레이블 */
  label: string;
  /** 초기화 기준 문구 */
  initial: string;
  /** 현재 검증을 앞서지 않는 서버 안내 */
  serverError?: string;
  /** 호출자 접근성 설명 식별자 */
  'aria-describedby'?: string;
}

/**
 * @description 문자열 편집 값·변경·블러·오류를 Showcase 편집기에 연결하는 어댑터
 * @param props - 레이블·초기 문구·서버 안내
 * @returns 필드 컨텍스트와 연결된 리치 편집기
 * @throws 없음
 */
const FormEasyEditor = ({ ref, ...props }: FormEasyEditorProps): JSX.Element => {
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
      <EasyEditor
        id={props.id}
        name={field.name}
        ref={ref}
        label={props.label}
        initial={props.initial}
        describedBy={props['aria-describedby']}
        value={field.state.value}
        error={firstFieldError(field.state.meta.errors) ?? props.serverError}
        onChange={field.handleChange}
        onBlur={fieldValidation.onBlur}
      />
    </validationDescriptionContext.Provider>
  );
};

export type { FormEasyEditorProps };
export { FormEasyEditor };
