/**
 * 파일명: src/routes/sample/index.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 정적 Showcase 페이지 등록
 */

import { createFileRoute } from '@tanstack/react-router';
import { loadSample } from './-loader';
import { SampleView } from './-view';

export const Route = createFileRoute('/sample/')({ loader: loadSample, component: SampleView });
