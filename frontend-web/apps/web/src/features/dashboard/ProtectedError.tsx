/**
 * 파일명: src/features/dashboard/ProtectedError.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 보호 화면의 안전한 오류 복구 경계
 */

import { Alert } from '@myweb/ui/Alert';
import { Button } from '@myweb/ui/Button';
import { Link } from '@tanstack/react-router';
import { safeProtectedIssue } from './protectedIssue';

/** @description BFF 오류 코드와 요청 ID만 제한적으로 노출하는 보호 화면 */
function ProtectedError({ error, standalone = false }: { error: unknown; standalone?: boolean }) {
  const { code, requestId } = safeProtectedIssue(error);

  return (
    <main
      id="main-content"
      tabIndex={-1}
      className={`w-full min-w-0 space-y-4 py-12 ${
        standalone ? 'mx-auto max-w-shell px-5 tablet:px-8' : 'max-w-content'
      }`}
    >
      <h1 className="text-heading font-semibold">작업 공간을 열 수 없습니다.</h1>
      <Alert tone="error">잠시 후 다시 시도해 주세요.</Alert>
      {(code || requestId) && (
        <dl className="grid gap-1 text-sm text-muted">
          {code && (
            <div>
              <dt className="inline">오류 코드: </dt>
              <dd className="inline">{code}</dd>
            </div>
          )}
          {requestId && (
            <div>
              <dt className="inline">요청 ID: </dt>
              <dd className="inline wrap-anywhere">{requestId}</dd>
            </div>
          )}
        </dl>
      )}
      <div className="flex flex-wrap items-center gap-4">
        <Button type="button" onClick={() => window.location.reload()}>
          다시 시도
        </Button>
        <Link to="/" className="py-2 font-semibold text-accent underline">
          홈으로 이동
        </Link>
      </div>
    </main>
  );
}

export { ProtectedError };
