/**
 * 파일명: src/server/origin.server.ts
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 부팅 시 Showcase 전용 환경 검사
 */

import '@tanstack/react-start/server-only';
import { resolveShowcaseOrigin } from '../lib/showcaseOrigins.ts';

const SHOWCASE_ORIGIN = resolveShowcaseOrigin(process.env.SHOWCASE_ORIGIN, process.env.APP_ENV, {
  local: import.meta.env.VITE_LOCAL_SHOWCASE_ORIGIN,
  live: import.meta.env.VITE_LIVE_SHOWCASE_ORIGIN,
});
if (SHOWCASE_ORIGIN !== __MYWEB_SHOWCASE_ORIGIN__)
  throw new Error('SHOWCASE_ORIGIN must match the origin embedded in the Showcase build');

export { SHOWCASE_ORIGIN };
