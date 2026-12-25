/**
 * 파일명: src/components/FieldError.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 입력과 연결된 필드 오류 문단
 */

import { type JSX, useContext } from 'react';
import { validationDescriptionContext } from './validationDescriptionContext.ts';

/** 필드 오류 문단 계약 */
interface FieldErrorProps {
  /** 오류를 접근성 설명으로 연결한 입력 식별자 */
  fieldId?: string;
  /** 오류 문구. 없으면 표시하지 않음 */
  message?: string;
}

/**
 * @description 오류를 바로 알리거나, 대화상자가 이미 안내한 오류는 입력의 설명으로만 유지
 * @param props - 입력 식별자와 오류 문구
 * @returns 오류가 있을 때의 문단
 * @throws 없음
 */
const FieldError = ({ fieldId, message }: FieldErrorProps): JSX.Element | null => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */

  /* 4. 커스텀 훅 ================================================================================================================== */
  const isDescriptionOnly = useContext(validationDescriptionContext);

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  if (!message) return null;
  return (
    <p
      id={fieldId ? `${fieldId}-error` : undefined}
      role={isDescriptionOnly ? undefined : 'alert'}
      hidden={isDescriptionOnly}
      className={
        isDescriptionOnly
          ? 'hidden'
          : 'flex items-center gap-1.5 text-xs font-medium text-danger wrap-break-word break-keep'
      }
    >
      <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-current" />
      {message}
    </p>
  );
};

export type { FieldErrorProps };
export { FieldError };
