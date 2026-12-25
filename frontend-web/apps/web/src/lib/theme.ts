/**
 * 파일명: src/lib/theme.ts
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 문서 SSR의 선호값 읽기와 브라우저의 host-only 쿠키 전환
 */

import { createIsomorphicFn } from '@tanstack/react-start';
import { getCookie } from '@tanstack/react-start/server';
import { parseTheme } from '../server/theme.server.ts';

/** 지원 테마 값 */
interface ThemeValue {
  /** 라이트 또는 다크 테마 */
  theme: 'light' | 'dark';
}

const readInitialTheme = createIsomorphicFn()
  .server((): ThemeValue['theme'] | undefined => parseTheme(getCookie('mw-theme')))
  .client((): undefined => undefined);

/**
 * @description 현재 문서와 호스트 전용 테마 쿠키의 설정 또는 해제
 * @param nextTheme - 적용할 테마, 없으면 시스템 설정 복귀
 * @returns 없음
 * @throws 없음
 */
const applyTheme = (nextTheme?: ThemeValue['theme']): void => {
  if (nextTheme === undefined) {
    document.documentElement.removeAttribute('data-theme');
  } else {
    document.documentElement.dataset.theme = nextTheme;
  }
  const maxAge = nextTheme === undefined ? 0 : 31536000;
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `mw-theme=${nextTheme ?? ''}; Path=/; SameSite=Lax; Max-Age=${maxAge}${secure}`;
};

export type { ThemeValue };
export { applyTheme, readInitialTheme };
