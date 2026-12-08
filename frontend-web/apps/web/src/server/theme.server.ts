/**
 * 파일명: src/server/theme.server.ts
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: SSR에 반영할 비인증 테마 쿠키의 값 검증
 */

import '@tanstack/react-start/server-only';

import type { Theme } from '../lib/theme';

/** @description 정확히 일치하는 테마만 수용하고 미설정·오염값은 CSS에 위임 */
function parseTheme(value: string | undefined): Theme | undefined {
  if (value === 'light' || value === 'dark') return value;
  return undefined;
}

export { parseTheme };
