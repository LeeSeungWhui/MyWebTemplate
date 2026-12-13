/**
 * 파일명: src/components/controls/EditorTextarea.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 편집기 전용 네이티브 여러 줄 입력
 */

import type { JSX, Ref } from 'react';

/** 편집기 입력 계약 */
interface EditorTextareaProps {
  /** 연결 레이블 식별자 */
  id: string;
  /** 폼 필드 이름 */
  name?: string;
  /** 필드 오류 문구 */
  error?: string;
  /** 현재 문자열 값 */
  value: string;
  /** 표시 줄 수 */
  rows?: number;
  /** 최대 입력 길이 */
  maxLength?: number;
  /** 접근성 설명 식별자 */
  describedBy?: string;
  /** 네이티브 입력 요소 참조 */
  ref?: Ref<HTMLTextAreaElement>;
  /** 문자열 변경 처리 */
  onValueChange: (value: string) => void;
  /** 입력 이탈 처리 */
  onBlur?: () => void;
}

/**
 * @description 조합·커서를 유지하는 편집기 전용 여러 줄 입력
 * @param props - 식별자·이름·값·오류·변경 처리
 * @returns 서식 편집기에 연결되는 네이티브 입력
 * @throws 없음
 */
const EditorTextarea = ({
  id,
  name,
  error,
  value,
  rows = 5,
  maxLength,
  describedBy,
  ref,
  onValueChange,
  onBlur,
}: EditorTextareaProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <textarea
      id={id}
      name={name}
      aria-invalid={error ? true : undefined}
      aria-describedby={describedBy}
      ref={ref}
      rows={rows}
      value={value}
      maxLength={maxLength}
      onChange={(event) => onValueChange(event.currentTarget.value)}
      onBlur={onBlur}
      className="block w-full resize-y rounded-md border border-control bg-surface p-3 text-base text-content focus:border-accent aria-invalid:border-danger tablet:text-sm"
    />
  );
};

export type { EditorTextareaProps };
export { EditorTextarea };
