/**
 * 파일명: src/routes/index.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 공개 홈 라우트 등록과 뷰 입력 연결
 */

import { createFileRoute } from '@tanstack/react-router';
import { loadHome } from './-loader';
import { HomeView } from './-view';

/** @description 공개 홈 표제의 뷰 전달 */
function HomePage() {
  const context = Route.useRouteContext();
  return <HomeView context={context} />;
}

export const Route = createFileRoute('/')({
  component: HomePage,
  loader: loadHome,
});
