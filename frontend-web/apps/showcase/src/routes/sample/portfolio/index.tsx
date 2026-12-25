/**
 * 파일명: src/routes/sample/portfolio/index.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 정적 Showcase 페이지 등록
 */

import { createFileRoute } from '@tanstack/react-router';
import { loadSamplePortfolio } from './-loader.ts';
import { SamplePortfolioView } from './-view.tsx';

export const Route = createFileRoute('/sample/portfolio/')({
  loader: loadSamplePortfolio,
  component: SamplePortfolioView,
});
