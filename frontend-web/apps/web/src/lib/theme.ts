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

/** @description 현재 문서와 호스트 전용 테마 쿠키의 설정 또는 해제 */
function applyTheme(next?: Theme): void {
  if (next === undefined) {
    document.documentElement.removeAttribute('data-theme');
  } else {
    document.documentElement.dataset.theme = next;
  }
  const maxAge = next === undefined ? 0 : 31536000;
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  // biome-ignore lint/suspicious/noDocumentCookie: Max-Age and scheme-dependent Secure are required for this preference.
  document.cookie = `mw-theme=${next ?? ''}; Path=/; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

export type { Theme };
export { applyTheme, readInitialTheme };
