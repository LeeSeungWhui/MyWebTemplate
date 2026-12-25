/**
 * 파일명: src/routes/login/index.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 로그인 라우트와 인증 폼의 타입 지정 props 연결
 */

import { createFileRoute } from '@tanstack/react-router';
import type { JSX } from 'react';
import { sanitizeInternalPath } from '../../lib/reservedRoutes.ts';
import { loadLogin, loginSearchSchema } from './-loader.ts';
import { LoginView } from './-view.tsx';

/**
 * @description 검색 복귀 위치와 라우터 소유 API 문맥 전달
 * @returns 로그인 화면 요소
 * @throws 없음
 */
const LoginPage = (): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */
  const { returnTo, next: nextPathCandidate } = Route.useSearch();
  const routeContext = Route.useRouteContext();

  /* 3. UI·폼 ====================================================================================================================== */

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return <LoginView context={routeContext} nextPath={sanitizeInternalPath(returnTo ?? nextPathCandidate)} />;
};

export const Route = createFileRoute('/login/')({
  validateSearch: loginSearchSchema,
  loader: loadLogin,
  component: LoginPage,
});
