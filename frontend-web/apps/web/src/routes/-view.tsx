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
import { Skeleton } from '@myweb/ui/Skeleton';
import { surfaceClassName } from '@myweb/ui/surfaceClassName';
import { Link } from '@tanstack/react-router';
import { type JSX, useState } from 'react';
import { landingMembershipOptions } from '../features/auth/sessionQuery';
import * as Api from '../lib/api';
import { type ApiRouteContext, createLogoutWebMutation } from '../lib/api/client';
import { extractApiError } from '../lib/api/extractApiError';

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
  const membershipQuery = Api.useGet(landingMembershipOptions);
  const logoutMutation = Api.usePost(createLogoutWebMutation, { silentError: true });
  const membershipValue = membershipQuery.data;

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
      className="mx-auto w-full max-w-shell px-5 py-12 tablet:px-8 tablet:py-20 desktop:py-24"
    >
      <div className="grid items-start gap-8 desktop:max-w-content desktop:grid-cols-[minmax(0,1fr)_25rem] desktop:gap-16">
        <div className="grid min-w-0 justify-items-start gap-6">
          <p className="text-sm font-semibold text-accent">웹 애플리케이션 템플릿</p>
          <div className="space-y-4">
            <h1 className="font-semibold text-title tablet:text-display wrap-anywhere">MyWebTemplate</h1>
            <p className="max-w-[33.75rem] text-muted wrap-break-word break-keep">
              공개 페이지와 업무 화면을 만드는 웹 애플리케이션의 출발점입니다. 라우팅, 스타일 토큰, API 계약을 하나의
              워크스페이스에서 관리합니다.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              to="/login"
              className={buttonClassName({ tone: membershipValue === false ? 'primary' : 'secondary' })}
            >
              로그인
            </Link>
            <Link
              to="/dashboard"
              className={buttonClassName({ tone: membershipValue === true ? 'primary' : 'secondary' })}
            >
              대시보드
            </Link>
            {showcaseOrigin && (
              <a href={showcaseOrigin} referrerPolicy="no-referrer" className={buttonClassName({ tone: 'secondary' })}>
                Showcase 둘러보기
              </a>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {membershipQuery.isPending && <Skeleton />}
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
              <Alert tone="info">현재 로그인 상태를 확인할 수 없습니다. 잠시 후 다시 시도해 주세요.</Alert>
            )}
            {logoutError && <Alert tone="error">{logoutError}</Alert>}
          </div>
        </div>
        <section id="foundation" aria-labelledby="foundation-title" className="space-y-3">
          <h2 id="foundation-title" className="text-heading font-semibold">
            기반 구성
          </h2>
          <dl className={`divide-y divide-line ${surfaceClassName}`}>
            <div className="p-4">
              <dt className="font-semibold">라우팅</dt>
              <dd className="mt-1 text-sm text-muted">TanStack Start의 파일 기반 SSR</dd>
            </div>
            <div className="p-4">
              <dt className="font-semibold">스타일</dt>
              <dd className="mt-1 text-sm text-muted">Tailwind CSS의 시맨틱 디자인 토큰</dd>
            </div>
            <div className="p-4">
              <dt className="font-semibold">API 계약</dt>
              <dd className="mt-1 text-sm text-muted">OpenAPI에서 생성한 TypeScript SDK</dd>
            </div>
          </dl>
        </section>
      </div>
    </main>
  );
};

export type { HomeViewProps };
export { HomeView };
