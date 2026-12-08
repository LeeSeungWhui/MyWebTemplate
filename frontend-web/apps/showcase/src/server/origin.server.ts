/**
 * 파일명: src/server/origin.server.ts
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 부팅 시 Showcase 전용 환경 검사
 */

import '@tanstack/react-start/server-only';
import { resolveShowcaseOrigin } from '../lib/showcaseOrigins';

const SHOWCASE_ORIGIN = resolveShowcaseOrigin(process.env.SHOWCASE_ORIGIN, process.env.APP_ENV);
if (SHOWCASE_ORIGIN !== __MYWEB_SHOWCASE_ORIGIN__)
  throw new Error('SHOWCASE_ORIGIN must match the origin embedded in the Showcase build');

export { SHOWCASE_ORIGIN };
