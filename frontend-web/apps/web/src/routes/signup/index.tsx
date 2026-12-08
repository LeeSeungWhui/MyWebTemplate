/**
 * 파일명: src/routes/signup/index.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 공개 인증 라우트의 화면 문맥 전달
 */

import { createFileRoute } from '@tanstack/react-router';
import { loadSignup } from './-loader';
import { SignupView } from './-view';

/** @description 요청별 API 문맥을 폼으로 전달 */
function SignupPage() {
  return <SignupView context={Route.useRouteContext()} />;
}

export const Route = createFileRoute('/signup/')({ loader: loadSignup, component: SignupPage });
