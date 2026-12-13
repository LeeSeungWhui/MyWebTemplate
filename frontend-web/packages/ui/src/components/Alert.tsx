/**
 * 파일명: src/components/Alert.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 상태와 오류 안내
 */

import type { JSX, ReactNode } from 'react';

const toneClassMap: { info: string; success: string; warning: string; error: string } = {
  info: 'border-accent-border bg-accent-soft text-accent',
  success: 'border-success-border bg-success-soft text-success',
  warning: 'border-warning-border bg-warning-soft text-warning',
  error: 'border-danger-border bg-danger-soft text-danger',
};

/** 안내 표시 계약 */
interface AlertProps {
  /** 안내 본문 */
  children: ReactNode;
  /** 안내 톤 */
  tone?: keyof typeof toneClassMap;
}

/**
 * @description 오류는 즉시 알리고 나머지 상태는 공손하게 안내
 * @param props - 안내 본문과 톤
 * @returns 역할이 톤에 따라 달라지는 안내 영역
 * @throws 없음
 */
const Alert = ({ tone = 'info', children }: AlertProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`relative rounded-md border py-2 pr-3 pl-8 text-sm wrap-break-word break-keep ${toneClassMap[tone]}`}
      data-tone={tone}
    >
      <span aria-hidden="true" className="absolute top-4 left-3 size-1.5 rounded-full bg-current" />
      {children}
    </div>
  );
};

export type { AlertProps };
export { Alert };
