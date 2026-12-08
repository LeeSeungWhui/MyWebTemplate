/**
 * 파일명: src/lib/showcaseOrigins.ts
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 배포별 Showcase와 Core의 고정 공개 주소
 */

const LOCAL_SHOWCASE = 'http://showcase.localhost:4110';
const LIVE_SHOWCASE = 'https://showcase.hwiserver.duckdns.org';

/** @description 운영·격리 런타임을 구분하는 정확한 Showcase Origin */
function resolveShowcaseOrigin(
  configured: string | undefined,
  environment: string | undefined,
): string {
  if (environment !== 'dev' && environment !== 'test' && environment !== 'prod')
    throw new Error('APP_ENV must be dev, test, or prod');
  if (configured === LOCAL_SHOWCASE || (environment === 'prod' && configured === LIVE_SHOWCASE))
    return configured;
  throw new Error('SHOWCASE_ORIGIN must match the fixed local or production Showcase origin');
}

export { LIVE_SHOWCASE, LOCAL_SHOWCASE, resolveShowcaseOrigin };
