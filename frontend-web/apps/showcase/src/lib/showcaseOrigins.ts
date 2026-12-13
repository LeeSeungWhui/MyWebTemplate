/**
 * 파일명: src/lib/showcaseOrigins.ts
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 배포별 Showcase 고정 공개 주소 검증
 */

const LOCAL_SHOWCASE = 'http://showcase.localhost:4110';
const LIVE_SHOWCASE = 'https://showcase.hwiserver.duckdns.org';

/**
 * @description 운영·격리 런타임을 구분하는 정확한 Showcase Origin
 * @param configured - 빌드·부팅 시 주입된 Showcase 주소
 * @param environment - 현재 APP_ENV 값
 * @returns 검증된 Showcase Origin
 * @throws APP_ENV가 dev·test·prod가 아니거나 Origin이 고정값과 다르면 발생
 */
const resolveShowcaseOrigin = (configured: string | undefined, environment: string | undefined): string => {
  if (environment !== 'dev' && environment !== 'test' && environment !== 'prod')
    throw new Error('APP_ENV must be dev, test, or prod');
  if (configured === LOCAL_SHOWCASE || (environment === 'prod' && configured === LIVE_SHOWCASE)) return configured;
  throw new Error('SHOWCASE_ORIGIN must match the fixed local or production Showcase origin');
};

export { resolveShowcaseOrigin };
