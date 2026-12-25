/**
 * 파일명: src/form/ValidationHost.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-16
 * 설명: 한 번의 제출에서 첫 오류만 안내하는 공용 대화상자
 */

import { type JSX, type ReactNode, useEffect, useRef, useState } from 'react';
import { AlertDialog } from '../components/AlertDialog.tsx';
import { validationContext } from './validationContext.ts';

/** 입력 오류 대화상자를 공유할 문서 */
interface ValidationHostProps {
  /** 폼을 포함하는 문서 트리 */
  children: ReactNode;
}

/**
 * @description 문서별 단일 확인 대화상자와 닫기 후 초점 복원
 * @param props - 폼을 포함하는 문서 트리
 * @returns 제출 오류 안내가 연결된 문서
 * @throws 없음
 */
const ValidationHost = ({ children }: ValidationHostProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */
  const [notice, setNotice] = useState<{ formId: string; message: string } | null>(null);
  const restoreFocusRef = useRef<(() => void) | null>(null);

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */
  /**
   * @description 첫 오류 안내만 열고 대상 초점 복원 예약
   * @param formId - 제출한 폼 식별자
   * @param message - 오류 안내
   * @param restoreFocus - 대화상자 닫기 후 실행할 초점 복원
   * @returns 없음
   * @throws 없음
   */
  const showValidation = (formId: string, message: string, restoreFocus: () => void): void => {
    if (restoreFocusRef.current) return;
    restoreFocusRef.current = restoreFocus;
    setNotice({ formId, message });
  };

  /* 6. useEffect ================================================================================================================== */
  /** @description 네이티브 대화상자 정리와 오프너 복구가 끝난 다음 필드로 이동 */
  useEffect(() => {
    if (notice || !restoreFocusRef.current) return;
    const restoreFocus = restoreFocusRef.current;
    restoreFocusRef.current = null;
    restoreFocus();
  }, [notice]);

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <validationContext.Provider value={{ formId: notice?.formId, show: showValidation }}>
      {children}
      {notice && <AlertDialog open tone="error" message={notice.message} onClose={() => setNotice(null)} />}
    </validationContext.Provider>
  );
};

export type { ValidationHostProps };
export { ValidationHost };
