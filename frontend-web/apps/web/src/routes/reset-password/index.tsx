/**
 * 파일명: src/routes/reset-password/index.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 공개 인증 라우트의 화면 문맥 전달
 */

import { createFileRoute } from '@tanstack/react-router';
import { loadResetPassword } from './-loader';
import { ResetPasswordView } from './-view';

/** @description 요청별 API 문맥을 폼으로 전달 */
function ResetPasswordPage() {
  return <ResetPasswordView context={Route.useRouteContext()} />;
}

export const Route = createFileRoute('/reset-password/')({
  loader: loadResetPassword,
  component: ResetPasswordPage,
});
