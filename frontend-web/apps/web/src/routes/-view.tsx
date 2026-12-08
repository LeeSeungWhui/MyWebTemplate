/**
 * 파일명: src/routes/-view.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: MyWebTemplate 공개 홈과 기반 구성 소개
 */

import { useSuspenseQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Alert } from '../components/Alert';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { webSessionOptions } from '../features/auth/sessionQuery';
import { type ApiRouteContext, logoutWeb } from '../lib/api/client';
import { useEasyObjRef } from '../lib/easy/useEasyObjRef';

/** @description 템플릿 소개와 기반 구성으로 이루어진 공개 홈 화면 */
function HomeView({ context }: { context: ApiRouteContext }) {
  /* 1. 상수 ==== */
  const showcaseOrigin = import.meta.env.VITE_SHOWCASE_URL;

  /* 2. 서버 데이터 ==== */
  const { data: session } = useSuspenseQuery(webSessionOptions(context.apiClient));

  /* 3. UI·폼 ==== */
  const [ui, uiRef] = useEasyObjRef(() => ({ isLoggingOut: false, error: '' }));
  const uiObj = uiRef.current;

  /* 5. 함수 ==== */
  /** @description 세션 폐기 직후 현재 URL을 유지하고 모든 탭의 신원 재검증 */
  async function logout(): Promise<void> {
    uiObj.isLoggingOut = true;
    uiObj.error = '';
    if (await logoutWeb(context.apiClient)) {
      context.identityChanges.notify();
      window.location.reload();
      return;
    }
    uiObj.isLoggingOut = false;
    uiObj.error = '로그아웃 요청을 완료하지 못했습니다. 다시 시도해 주세요.';
  }

  /* 7. 렌더링 ==== */
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="mx-auto w-full max-w-[960px] px-5 py-12 tablet:px-8 tablet:py-20 desktop:py-24"
    >
      <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
        {session === 'member' && (
          <>
            <Badge tone="success">로그인 상태</Badge>
            <Button type="button" tone="secondary" disabled={ui.isLoggingOut} onClick={logout}>
              {ui.isLoggingOut ? '로그아웃 중…' : '로그아웃'}
            </Button>
          </>
        )}
        {session === 'guest' && <Badge>게스트</Badge>}
        {session === 'unavailable' && (
          <Alert tone="info">
            현재 로그인 상태를 확인할 수 없습니다. 잠시 후 다시 시도해 주세요.
          </Alert>
        )}
        {ui.error && <Alert tone="error">{ui.error}</Alert>}
      </div>
      <header className="grid justify-items-start gap-6 border-b border-line pb-10 tablet:pb-14">
        <p className="text-sm font-semibold text-accent">웹 애플리케이션 템플릿</p>
        <div className="space-y-4">
          <h1 className="font-semibold text-title tablet:text-display wrap-anywhere">
            MyWebTemplate
          </h1>
          <p className="max-w-[540px] wrap-break-word break-keep text-muted">
            공개 페이지와 업무 화면을 만드는 웹 애플리케이션의 출발점입니다. 라우팅, 스타일 토큰,
            API 계약을 하나의 워크스페이스에서 관리합니다.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link
            to="/login"
            className="rounded-md bg-accent px-4 py-2 font-medium text-on-accent hover:bg-accent-hover"
          >
            로그인
          </Link>
          <Link
            className="rounded-md border border-line bg-surface px-4 py-2 font-medium hover:text-accent"
            to="/dashboard"
          >
            대시보드
          </Link>
          {showcaseOrigin ? (
            <a
              href={showcaseOrigin}
              referrerPolicy="no-referrer"
              className="rounded-md border border-line bg-surface px-4 py-2 font-medium hover:text-accent"
            >
              Showcase 둘러보기
            </a>
          ) : null}
        </div>
      </header>
      <section id="foundation" aria-labelledby="foundation-title" className="space-y-5 pt-8">
        <h2 id="foundation-title" className="text-heading font-semibold">
          기반 구성
        </h2>
        <dl className="grid gap-3 tablet:grid-cols-3">
          <div className="rounded-md border border-line bg-surface p-4">
            <dt className="font-semibold">라우팅</dt>
            <dd className="mt-1 text-sm text-muted">TanStack Start의 파일 기반 SSR</dd>
          </div>
          <div className="rounded-md border border-line bg-surface p-4">
            <dt className="font-semibold">스타일</dt>
            <dd className="mt-1 text-sm text-muted">Tailwind CSS의 시맨틱 디자인 토큰</dd>
          </div>
          <div className="rounded-md border border-line bg-surface p-4">
            <dt className="font-semibold">API 계약</dt>
            <dd className="mt-1 text-sm text-muted">OpenAPI에서 생성한 TypeScript SDK</dd>
          </div>
        </dl>
      </section>
    </main>
  );
}

export { HomeView };
