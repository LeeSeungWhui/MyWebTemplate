/**
 * 파일명: vitest.config.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: Showcase 테스트 검색 경로·커버리지 하한과 Start 빌드 플러그인 분리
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
    coverage: {
      provider: 'v8',
      reporter: ['text-summary'],
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/routeTree.gen.ts'],
      // V2-033 U8 raises functions and branches to 70; until then the measured floor must not drop.
      thresholds: { lines: 70, statements: 70, functions: 69, branches: 62 },
    },
  },
});
