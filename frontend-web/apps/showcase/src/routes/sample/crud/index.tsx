/**
 * 파일명: src/routes/sample/crud/index.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 정적 Showcase 페이지 등록
 */

import { createFileRoute } from '@tanstack/react-router';
import { crudSearch, loadCrud } from './-loader.ts';
import { CrudView } from './-view.tsx';

export const Route = createFileRoute('/sample/crud/')({
  validateSearch: crudSearch,
  loader: loadCrud,
  component: CrudView,
});
