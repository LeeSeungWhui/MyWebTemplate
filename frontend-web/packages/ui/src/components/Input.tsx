/**
 * 파일명: src/components/Input.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 레이블과 오류를 연결하는 공용 제어 입력
 */

import {
  type CompositionEvent,
  type InputHTMLAttributes,
  type JSX,
  type KeyboardEvent,
  type ReactNode,
  type Ref,
  useRef,
} from 'react';
import { FieldFrame } from './FieldFrame.tsx';
import { fieldDescription } from './fieldDescription.ts';

const IME_ENTER_FOLLOWUP_MS = 80;

/** 한 줄 입력 계약 */
interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  /** 직접 change 이벤트 사용 금지 */
  onChange?: never;
  /** 네이티브 입력 요소 참조 */
  ref?: Ref<HTMLInputElement>;
  /** 연결 레이블 식별자 */
  id: string;
  /** 화면 레이블 */
  label: string;
  /** 현재 문자열 값 */
  value: string;
  /** 필드 오류 문구 */
  error?: string;
  /** 레이블·오류와 무관하게 입력 상자를 기준으로 배치할 장식이나 후보 목록 */
  adornment?: ReactNode;
  /** 문자열 변경 처리 */
  onValueChange: (value: string) => void;
}

/**
 * @description IME 확정 Enter의 중복 제출을 막는 레이블·오류 연결 제어 입력
 * @param props - 레이블·값·오류·변경 처리
 * @returns 레이블과 오류가 연결된 입력 요소
 * @throws 없음
 */
const Input = ({
  id,
  label,
  value,
  error,
  onValueChange,
  onCompositionEnd,
  onKeyDown,
  onKeyUp,
  className,
  adornment,
  ...props
}: InputProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */
  /** 한글 IME 조합 확정 Enter의 중복 제출을 막는 동기 가드 (IME 이벤트 순서 대응) */
  const imeEnterPendingRef = useRef(false);
  const imeEnterCommitAtRef = useRef(-Infinity);

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */
  /**
   * @description 조합 종료 시각을 기록해 직후 Enter 중복 제출 차단
   * @param event - 조합 종료 이벤트
   * @returns 없음
   * @throws 없음
   */
  const handleCompositionEnd = (event: CompositionEvent<HTMLInputElement>): void => {
    if (imeEnterPendingRef.current) {
      imeEnterPendingRef.current = false;
      imeEnterCommitAtRef.current = performance.now();
    }
    onCompositionEnd?.(event);
  };

  /**
   * @description IME 조합 확정 Enter와 직후 중복 Enter 억제
   * @param event - 키 입력 이벤트
   * @returns 없음
   * @throws 없음
   */
  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    const { isComposing, keyCode } = event.nativeEvent;
    if ((event.key === 'Process' || event.key === 'Enter') && (isComposing || keyCode === 229)) {
      if (event.code === 'Enter' && keyCode === 229) imeEnterPendingRef.current = true;
      if (event.key === 'Enter') event.preventDefault();
    } else {
      imeEnterPendingRef.current = false;
      if (event.key === 'Enter') {
        const elapsed = performance.now() - imeEnterCommitAtRef.current;
        if (elapsed >= 0 && elapsed < IME_ENTER_FOLLOWUP_MS) {
          event.preventDefault();
          imeEnterCommitAtRef.current = -Infinity;
        }
      }
    }
    onKeyDown?.(event);
  };

  /**
   * @description Enter 키를 놓으면 조합 확정 대기 상태 해제
   * @param event - 키 해제 이벤트
   * @returns 없음
   * @throws 없음
   */
  const handleKeyUp = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.code === 'Enter') imeEnterPendingRef.current = false;
    onKeyUp?.(event);
  };

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <FieldFrame id={id} label={label} error={error}>
      <div className="relative grid min-w-0">
        <input
          {...props}
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={fieldDescription(id, error, props['aria-describedby'])}
          value={value}
          onChange={(event) => onValueChange(event.currentTarget.value)}
          onCompositionEnd={handleCompositionEnd}
          onKeyDown={handleKeyDown}
          onKeyUp={handleKeyUp}
          className={`min-h-10 w-full min-w-0 rounded-md border border-control bg-surface px-3 py-2 text-base text-content shadow-xs transition-colors placeholder:text-muted hover:border-accent/60 focus:border-accent disabled:bg-surface-subtle disabled:opacity-60 aria-invalid:border-danger aria-invalid:bg-danger-soft/30 tablet:text-sm ${className ?? ''}`}
        />
        {adornment}
      </div>
    </FieldFrame>
  );
};

export type { InputProps };
export { Input };
