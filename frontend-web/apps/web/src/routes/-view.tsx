/**
 * 파일명: src/routes/-view.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-13
 * 설명: MyWebTemplate 공개 홈과 기반 구성 소개
 */

import { Alert } from '@myweb/ui/Alert';
import { Badge } from '@myweb/ui/Badge';
import { Button } from '@myweb/ui/Button';
import { buttonClassName } from '@myweb/ui/buttonClassName';
import { Link } from '@tanstack/react-router';
import { type JSX, useState } from 'react';
import { GET_SESSION, LOGOUT } from '../features/auth/authOperations.ts';
import type { ApiRouteContext } from '../lib/api/client.ts';
import { extractApiError } from '../lib/api/extractApiError.ts';
import * as Api from '../lib/api/index.ts';

/** 공개 홈 화면 계약 */
interface HomeViewProps {
  /** 라우터 API·세션 문맥 */
  context: ApiRouteContext;
}

/**
 * @description 템플릿 소개와 기반 구성으로 이루어진 공개 홈 화면
 * @param props - 라우터 API 문맥
 * @returns 공개 홈 화면 요소
 * @throws 없음
 */
const HomeView = ({ context }: HomeViewProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */
  const showcaseOrigin = import.meta.env.VITE_SHOWCASE_URL;

  /* 2. 서버 데이터 ================================================================================================================ */
  const membershipQuery = Api.useGet(GET_SESSION);
  const logoutMutation = Api.usePost(LOGOUT, { silentError: true });
  const membershipValue = membershipQuery.isError ? null : membershipQuery.data;

  /* 3. UI·폼 ====================================================================================================================== */
  const [logoutError, setLogoutError] = useState('');

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */
  /**
   * @description 세션 폐기 직후 현재 URL을 유지하고 모든 탭의 신원 재검증
   * @returns 없음
   * @throws 없음
   */
  const handleLogout = async (): Promise<void> => {
    setLogoutError('');
    try {
      await logoutMutation.mutateAsync({});
      context.identityChanges.notify();
      window.location.reload();
    } catch (logoutFailure) {
      const logoutIssue = extractApiError(logoutFailure);
      if (!logoutIssue.isTransportError && !logoutIssue.isCanceled) setLogoutError(logoutIssue.message);
    }
  };

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="mx-auto grid w-full max-w-shell items-center gap-10 px-5 py-9 tablet:min-h-[calc(100svh-var(--spacing-header))] tablet:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] tablet:gap-7 tablet:px-6 tablet:py-12 desktop:gap-16 desktop:px-12 desktop:py-16"
    >
      <div className="grid min-w-0 justify-items-start gap-6 desktop:gap-8">
        <div className="flex min-h-6 flex-wrap items-center gap-3">
          {membershipQuery.isPending && (
            <p role="status" className="text-sm text-muted">
              로그인 상태 확인 중…
            </p>
          )}
          {membershipValue === true && (
            <>
              <Badge tone="success">로그인 상태</Badge>
              <Button
                type="button"
                tone="secondary"
                size="sm"
                disabled={logoutMutation.isPending}
                onClick={handleLogout}
              >
                {logoutMutation.isPending ? '로그아웃 중…' : '로그아웃'}
              </Button>
            </>
          )}
          {membershipValue === false && <Badge>게스트</Badge>}
          {membershipValue === null && (
            <>
              <Alert tone="info">현재 로그인 상태를 확인할 수 없습니다.</Alert>
              <Button
                type="button"
                tone="secondary"
                size="sm"
                loading={membershipQuery.isFetching}
                onClick={() => void membershipQuery.refetch()}
              >
                다시 확인
              </Button>
            </>
          )}
          {logoutError && <Alert tone="error">{logoutError}</Alert>}
        </div>
        <div className="grid gap-4 wrap-anywhere break-keep desktop:gap-5">
          <h1 className="text-3xl font-bold tablet:text-4xl desktop:text-display">
            {import.meta.env.VITE_PROJECT_NAME}
          </h1>
          <p className="max-w-[25rem] text-base leading-relaxed text-muted desktop:text-lg">
            업무를 등록하고 진행 상태를 관리하세요. 최근 업무와 금액은 대시보드에서 한눈에 볼 수 있어요.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link
            to="/login"
            className={buttonClassName({ tone: membershipValue === false ? 'primary' : 'secondary', size: 'lg' })}
          >
            로그인
          </Link>
          <Link
            to="/dashboard"
            className={buttonClassName({ tone: membershipValue === true ? 'primary' : 'secondary', size: 'lg' })}
          >
            대시보드
          </Link>
        </div>
        {showcaseOrigin && (
          <a
            href={showcaseOrigin}
            referrerPolicy="no-referrer"
            className="inline-flex min-h-8 items-center gap-2 text-sm font-medium text-muted underline decoration-control underline-offset-[0.25rem] after:size-2 after:rotate-45 after:border-t after:border-r hover:text-accent"
          >
            Showcase 둘러보기
          </a>
        )}
      </div>
      <div
        aria-hidden="true"
        className="relative isolate overflow-hidden rounded-lg bg-accent-soft px-5 py-7 tablet:px-7 tablet:py-10 desktop:px-12 desktop:py-14"
      >
        <div className="absolute inset-y-0 right-[12%] -z-10 w-[38%] -skew-x-12 border-x border-accent/20 bg-accent/5" />
        <div className="absolute inset-y-0 right-[19%] -z-10 w-[24%] -skew-x-12 border-x border-accent/15" />
        <ol className="grid text-3xl font-semibold text-content tablet:text-4xl desktop:text-6xl">
          <li className="flex items-center gap-4 border-y border-accent/40 py-4 desktop:gap-7 desktop:py-6">
            <span className="font-mono text-sm text-accent">01</span>
            준비
            <span className="ml-auto size-5 rounded-full border-2 border-accent desktop:size-7" />
          </li>
          <li className="flex items-center gap-4 border-b border-accent/40 py-4 pl-[8%] desktop:gap-7 desktop:py-6">
            <span className="font-mono text-sm text-accent">02</span>
            진행 중
            <span className="ml-auto size-5 rounded-full border-2 border-accent before:block before:h-full before:w-1/2 before:rounded-l-[0.875rem] before:bg-accent desktop:size-7" />
          </li>
          <li className="flex items-center gap-4 border-b border-accent/40 py-4 pl-[16%] text-accent desktop:gap-7 desktop:py-6">
            <span className="font-mono text-sm">03</span>
            완료
            <span className="ml-auto grid size-5 place-items-center rounded-full bg-accent before:mb-0.5 before:h-2.5 before:w-1.5 before:rotate-45 before:border-r-2 before:border-b-2 before:border-on-accent desktop:size-7 desktop:before:h-3 desktop:before:w-2" />
          </li>
        </ol>
      </div>
    </main>
  );
};

export type { HomeViewProps };
export { HomeView };
