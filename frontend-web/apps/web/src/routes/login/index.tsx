/**
 * 파일명: src/routes/login/index.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 로그인 라우트와 인증 폼의 타입 지정 props 연결
 */

import { createFileRoute } from '@tanstack/react-router';
import { sanitizeInternalPath } from '../../lib/auth/session';
import { loadLogin, loginSearchSchema } from './-loader';
import { LoginView } from './-view';

/** @description 검색 복귀 위치와 라우터 소유 API 문맥 전달 */
function LoginPage() {
  const { returnTo, next } = Route.useSearch();
  const context = Route.useRouteContext();
  return <LoginView context={context} nextPath={sanitizeInternalPath(returnTo ?? next)} />;
}

export const Route = createFileRoute('/login/')({
  validateSearch: loginSearchSchema,
  loader: loadLogin,
  component: LoginPage,
});
