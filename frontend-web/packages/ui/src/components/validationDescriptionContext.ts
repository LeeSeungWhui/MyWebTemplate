/**
 * 파일명: src/components/validationDescriptionContext.ts
 * 작성자: LSH
 * 갱신일: 2026-12-16
 * 설명: 폼 대화상자에서 안내한 오류의 레이블 연결을 유지하는 표시 문맥
 */

import { createContext } from 'react';

const validationDescriptionContext = createContext(false);

export { validationDescriptionContext };
