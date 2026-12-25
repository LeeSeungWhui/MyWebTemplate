/**
 * 파일명: src/components/FieldFrame.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 공통 입력 레이블 및 오류 연결
 */

import { type JSX, type ReactNode, useContext } from 'react';
import { validationDescriptionContext } from './validationDescriptionContext.ts';

/** 입력 레이블·오류 표시 계약 */
interface FieldFrameProps {
  /** 연결할 입력 식별자 */
  id: string;
  /** 표시 레이블 */
  label: string;
  /** 필드 오류 문구 */
  error?: string;
  /** 실제 입력 요소 */
  children: ReactNode;
}

/**
 * @description 입력에 연결된 레이블 및 오류 안내 영역
 * @param props - 입력 식별자·레이블·오류·입력 요소
 * @returns 레이블과 오류를 포함한 입력 래퍼
 * @throws 없음
 */
const FieldFrame = ({ id, label, error, children }: FieldFrameProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */

  /* 4. 커스텀 훅 ================================================================================================================== */
  const isDescriptionOnly = useContext(validationDescriptionContext);

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <div className="grid min-w-0 gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-content wrap-break-word break-keep">
        {label}
      </label>
      {children}
      {error && (
        <p
          id={`${id}-error`}
          role={isDescriptionOnly ? undefined : 'alert'}
          hidden={isDescriptionOnly}
          className={
            isDescriptionOnly
              ? 'hidden'
              : 'flex items-center gap-1.5 text-xs font-medium text-danger wrap-break-word break-keep'
          }
        >
          <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-current" />
          {error}
        </p>
      )}
    </div>
  );
};

export type { FieldFrameProps };
export { FieldFrame };
