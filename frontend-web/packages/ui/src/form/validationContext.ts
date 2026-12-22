/**
 * 파일명: src/form/validationContext.ts
 * 작성자: LSH
 * 갱신일: 2026-12-16
 * 설명: 폼별 오류 안내를 현재 문서 트리의 대화상자로 전달
 */

import { createContext } from 'react';

/** 입력 오류 안내 요청 */
interface ValidationNotice {
  /** 현재 대화상자를 연 폼의 식별자 */
  formId: string | undefined;
  /** 표시할 오류와 닫은 뒤 실행할 초점 이동 */
  show: (formId: string, message: string, restoreFocus: () => void) => void;
}

const validationContext = createContext<ValidationNotice | null>(null);

export { validationContext };
