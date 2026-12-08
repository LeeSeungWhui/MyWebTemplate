/**
 * 파일명: src/routes/portfolio/index.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 정적 Showcase 페이지 등록
 */

import { createFileRoute } from '@tanstack/react-router';
import { loadPortfolio } from './-loader';
import { PortfolioView } from './-view';

export const Route = createFileRoute('/portfolio/')({
  loader: loadPortfolio,
  component: PortfolioView,
});
