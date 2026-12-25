/**
 * 파일명: src/routes/sample/dashboard/index.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 정적 Showcase 페이지 등록
 */

import { createFileRoute } from '@tanstack/react-router';
import { loadDashboard } from './-loader.ts';
import { DashboardView } from './-view.tsx';

export const Route = createFileRoute('/sample/dashboard/')({
  loader: loadDashboard,
  component: DashboardView,
});
