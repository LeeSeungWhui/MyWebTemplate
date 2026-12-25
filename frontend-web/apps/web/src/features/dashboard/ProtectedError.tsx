/**
 * 파일명: src/features/dashboard/ProtectedError.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 보호 화면의 안전한 오류 복구 경계
 */

import { Alert } from '@myweb/ui/Alert';
import { Button } from '@myweb/ui/Button';
import { Link } from '@tanstack/react-router';
import type { JSX } from 'react';
import { projectProtectedIssue } from './projectProtectedIssue.ts';

/** 보호 오류 화면 계약 */
interface ProtectedErrorProps {
  /** 라우터가 전달한 원인 불명 오류 */
  error: unknown;
  /** 보호 셸 안에서 독립 본문으로 표시할지 여부 */
  standalone?: boolean;
}

/**
 * @description BFF 오류 코드와 요청 ID, 승인된 문구만 제한적으로 노출하는 보호 화면
 * @param props - 원본 오류와 독립 본문 표시 여부
 * @returns 다시 시도와 홈 이동을 제공하는 오류 화면
 * @throws 없음
 */
const ProtectedError = ({ error, standalone = false }: ProtectedErrorProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */
  const protectedIssueObj = projectProtectedIssue(error);

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className={`grid w-full min-w-0 content-start gap-4 py-8 break-keep [&>*]:max-w-[38rem] ${
        standalone ? 'mx-auto max-w-shell px-5 tablet:px-8' : 'max-w-content'
      }`}
    >
      <h1 className="text-heading font-semibold">작업 공간을 열 수 없습니다.</h1>
      <Alert tone="error">{protectedIssueObj.message ?? '잠시 후 다시 시도해 주세요.'}</Alert>
      {protectedIssueObj.code || protectedIssueObj.requestId ? (
        <dl className="grid gap-1 text-sm text-muted wrap-anywhere">
          {protectedIssueObj.code ? (
            <div>
              <dt className="inline">오류 코드: </dt>
              <dd className="inline">{protectedIssueObj.code}</dd>
            </div>
          ) : null}
          {protectedIssueObj.requestId ? (
            <div>
              <dt className="inline">요청 ID: </dt>
              <dd className="inline wrap-anywhere">{protectedIssueObj.requestId}</dd>
            </div>
          ) : null}
        </dl>
      ) : null}
      <div className="flex flex-wrap items-center gap-4">
        <Button
          type="button"
          onClick={() => {
            window.location.reload();
          }}
        >
          다시 시도
        </Button>
        <Link to="/" className="py-2 font-semibold text-accent underline">
          홈으로 이동
        </Link>
      </div>
    </main>
  );
};

export type { ProtectedErrorProps };
export { ProtectedError };
