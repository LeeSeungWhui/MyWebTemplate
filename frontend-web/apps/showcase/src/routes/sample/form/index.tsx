/**
 * 파일명: src/routes/sample/form/index.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 정적 Showcase 페이지 등록
 */

import { createFileRoute } from '@tanstack/react-router';
import { loadForm } from './-loader';
import { FormView } from './-view';

export const Route = createFileRoute('/sample/form/')({ loader: loadForm, component: FormView });
