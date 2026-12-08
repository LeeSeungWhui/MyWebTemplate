/**
 * 파일명: src/lib/theme.ts
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 문서 SSR의 선호값 읽기와 브라우저의 host-only 쿠키 전환
 */

import { createIsomorphicFn } from '@tanstack/react-start';
import { getCookie } from '@tanstack/react-start/server';
import { parseTheme } from '../server/theme.server';

type Theme = 'light' | 'dark';

const readInitialTheme = createIsomorphicFn()
  .server((): Theme | undefined => parseTheme(getCookie('mw-theme')))
  .client((): undefined => undefined);

/** @description 브라우저의 현재 문서 및 해당 호스트에만 테마 저장 */
function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  // biome-ignore lint/suspicious/noDocumentCookie: Max-Age and scheme-dependent Secure are required for this preference.
  document.cookie = `mw-theme=${theme}; Path=/; SameSite=Lax; Max-Age=31536000${secure}`;
}

export type { Theme };
export { applyTheme, readInitialTheme };
