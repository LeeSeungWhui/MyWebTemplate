/**
 * 파일명: src/routes/forgot-password/index.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 공개 인증 라우트의 화면 문맥 전달
 */

import { createFileRoute } from '@tanstack/react-router';
import { loadForgotPassword } from './-loader';
import { ForgotPasswordView } from './-view';

/** @description 요청별 API 문맥을 폼으로 전달 */
function ForgotPasswordPage() {
  return <ForgotPasswordView context={Route.useRouteContext()} />;
}

export const Route = createFileRoute('/forgot-password/')({
  loader: loadForgotPassword,
  component: ForgotPasswordPage,
});
