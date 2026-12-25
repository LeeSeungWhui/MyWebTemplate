/**
 * 파일명: src/components/Select.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 네이티브 키보드 선택 입력
 */

import type { JSX, Ref, SelectHTMLAttributes } from 'react';
import { FieldFrame } from './FieldFrame.tsx';
import { fieldDescription } from './fieldDescription.ts';

/** 선택 항목 계약 */
interface SelectOption {
  /** 제출 값 */
  value: string;
  /** 표시 문구 */
  label: string;
  /** 선택 비활성 여부 */
  disabled?: boolean;
}

/** 단일 선택 입력 계약 */
interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  /** 자식 옵션 직접 지정 금지 */
  children?: never;
  /** 다중 선택 미지원 */
  multiple?: false;
  /** 직접 change 이벤트 사용 금지 */
  onChange?: never;
  /** 네이티브 선택 요소 참조 */
  ref?: Ref<HTMLSelectElement>;
  /** 연결 레이블 식별자 */
  id: string;
  /** 화면 레이블 */
  label: string;
  /** 현재 선택 값 */
  value: string;
  /** 필드 오류 문구 */
  error?: string;
  /** 표시할 선택 항목 */
  options: readonly SelectOption[];
  /** 선택 변경 처리 */
  onValueChange: (value: string) => void;
}

/**
 * @description 레이블, 비활성 옵션 및 네이티브 방향키·문자 탐색 지원
 * @param props - 레이블·값·오류·선택 항목·변경 처리
 * @returns 레이블과 오류가 연결된 선택 입력
 * @throws 없음
 */
const Select = ({ id, label, value, error, options, onValueChange, className, ...props }: SelectProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <FieldFrame id={id} label={label} error={error}>
      <div className="relative">
        <select
          {...props}
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={fieldDescription(id, error, props['aria-describedby'])}
          value={value}
          onChange={(event) => onValueChange(event.currentTarget.value)}
          className={`min-h-10 w-full appearance-none rounded-md border border-control bg-surface py-2 pr-9 pl-3 text-base text-content shadow-xs transition-colors hover:border-accent/60 focus:border-accent disabled:bg-surface-subtle disabled:opacity-60 aria-invalid:border-danger aria-invalid:bg-danger-soft/30 tablet:text-sm ${className ?? ''}`}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value} disabled={option.disabled}>
              {option.label}
            </option>
          ))}
        </select>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 right-3 -mt-0.5 size-2 -translate-y-1/2 rotate-45 border-r-2 border-b-2 border-muted"
        />
      </div>
    </FieldFrame>
  );
};

export type { SelectOption, SelectProps };
export { Select };
