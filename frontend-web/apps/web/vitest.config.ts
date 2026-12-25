/**
 * 파일명: vitest.config.ts
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: Core 테스트 검색 경로·커버리지 하한과 Start 빌드 플러그인 분리
 */

import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';
import { project } from '../../project.ts';

// Start's Vite plugin uses the Vitest 5 cache hook; these Vitest 4 tests
// render the generated route tree without needing the Start build transforms.
export default defineConfig({
  define: { 'import.meta.env.VITE_PROJECT_NAME': JSON.stringify(project.name) },
  resolve: { alias: { '@': resolve(import.meta.dirname, 'src') } },
  test: {
    include: ['tests/**/*.test.{ts,tsx}'],
    coverage: {
      provider: 'v8',
      reporter: ['text-summary'],
      // The shared UI has its own tests and floors in packages/ui.
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/routeTree.gen.ts'],
      thresholds: { lines: 70, statements: 70, functions: 70, branches: 70 },
    },
  },
});
