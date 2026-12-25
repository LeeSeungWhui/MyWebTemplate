/**
 * 파일명: src/form/SubmitButton.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 제출 중 상태를 구독해 중복 제출을 막는 공용 제출 버튼
 */

import { useSelector } from '@tanstack/react-form';
import type { JSX } from 'react';
import { Button } from '../components/Button.tsx';
import { useFormContext } from './formContexts.ts';

/** 제출 버튼 계약 */
interface SubmitButtonProps {
  /** 기본 버튼 문구 */
  label: string;
  /** 제출 중 버튼 문구 */
  pendingLabel?: string;
  /** 호출자가 지정한 처리 중 여부 */
  loading?: boolean;
  /** 호출자가 지정한 비활성 여부 */
  disabled?: boolean;
}

/**
 * @description 폼 제출 중 문구와 비활성 상태를 자동으로 연결하는 버튼
 * @param props - 기본·대기 문구와 처리 중·비활성 상태
 * @returns 제출 동작과 처리 중 상태를 가진 버튼
 * @throws 없음
 */
const SubmitButton = ({
  label,
  pendingLabel = '처리 중…',
  loading = false,
  disabled = false,
}: SubmitButtonProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */
  const form = useFormContext();
  const isSubmitting = useSelector(form.store, (formState) => formState.isSubmitting);
  const isPending = loading || isSubmitting;

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <Button type="submit" aria-busy={isPending ? true : undefined} disabled={disabled || isPending}>
      {isPending ? pendingLabel : label}
    </Button>
  );
};

export type { SubmitButtonProps };
export { SubmitButton };
