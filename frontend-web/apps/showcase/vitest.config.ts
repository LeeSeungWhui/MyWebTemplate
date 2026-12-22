/**
 * 파일명: vitest.config.ts
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: Showcase 테스트 검색 경로와 Start 빌드 플러그인 분리
 */

import { defineConfig } from 'vitest/config';
import { project } from '../../project.ts';

// Start's Vite plugin uses the Vitest 5 cache hook; these Vitest 4 tests
// render the generated route tree without needing the Start build transforms.
export default defineConfig({
  define: {
    'import.meta.env.VITE_PROJECT_NAME': JSON.stringify(project.name),
    'import.meta.env.VITE_SHOWCASE_CORE_ORIGIN': JSON.stringify(project.local.core),
  },
  test: {
    include: ['tests/**/*.test.{ts,tsx}'],
  },
});
