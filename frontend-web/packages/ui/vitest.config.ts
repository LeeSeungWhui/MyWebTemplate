/**
 * 파일명: vitest.config.ts
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 공용 UI 테스트 검색 경로와 커버리지 하한
 */

import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.{ts,tsx}'],
    coverage: {
      provider: 'v8',
      reporter: ['text-summary'],
      include: ['src/**/*.{ts,tsx}'],
      thresholds: { lines: 70, statements: 70, functions: 70, branches: 70 },
    },
  },
});
