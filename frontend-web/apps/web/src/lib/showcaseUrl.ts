/**
 * 파일명: src/lib/showcaseUrl.ts
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: Core 빌드의 별도 Showcase 링크 허용 주소
 */

/** @description OFF 값 또는 정확한 지정 Origin만 인정하는 빌드 설정 */
function resolveShowcaseUrl(value: string | undefined): string {
  if (value === undefined || value === '') return '';
  if (
    value === 'http://showcase.localhost:4110' ||
    value === 'https://showcase.hwiserver.duckdns.org'
  )
    return value;
  throw new Error('VITE_SHOWCASE_URL must be empty or an exact allowed Showcase origin');
}

export { resolveShowcaseUrl };
