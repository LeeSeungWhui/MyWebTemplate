/**
 * 파일명: src/components/Textarea.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 여러 줄 제어 입력
 */

import type { JSX, Ref, TextareaHTMLAttributes } from 'react';
import { FieldFrame } from './FieldFrame.tsx';
import { fieldDescription } from './fieldDescription.ts';

/** 여러 줄 입력 계약 */
interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  /** 직접 change 이벤트 사용 금지 */
  onChange?: never;
  /** 네이티브 입력 요소 참조 */
  ref?: Ref<HTMLTextAreaElement>;
  /** 연결 레이블 식별자 */
  id: string;
  /** 작은 편집 대화상자의 두 줄 높이 허용 */
  compact?: boolean;
  /** 화면 레이블 */
  label: string;
  /** 현재 문자열 값 */
  value: string;
  /** 필드 오류 문구 */
  error?: string;
  /** 문자열 변경 처리 */
  onValueChange: (value: string) => void;
}

/**
 * @description 조합·커서를 유지하는 동기 문자열 변경과 여러 줄 입력
 * @param props - 레이블·값·오류·변경 처리
 * @returns 레이블과 오류가 연결된 여러 줄 입력
 * @throws 없음
 */
const Textarea = ({
  id,
  label,
  value,
  error,
  onValueChange,
  compact = false,
  className,
  ...props
}: TextareaProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <FieldFrame id={id} label={label} error={error}>
      <textarea
        {...props}
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={fieldDescription(id, error, props['aria-describedby'])}
        value={value}
        onChange={(event) => onValueChange(event.currentTarget.value)}
        className={`${compact ? 'min-h-[4rem]' : 'min-h-[6rem]'} w-full resize-y rounded-md border border-control bg-surface px-3 py-2 text-base text-content shadow-xs transition-colors placeholder:text-muted hover:border-accent/60 focus:border-accent disabled:bg-surface-subtle disabled:opacity-60 aria-invalid:border-danger aria-invalid:bg-danger-soft/30 tablet:text-sm ${className ?? ''}`}
      />
    </FieldFrame>
  );
};

export type { TextareaProps };
export { Textarea };
