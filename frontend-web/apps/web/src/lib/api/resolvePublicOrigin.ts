/**
 * 파일명: src/lib/api/resolvePublicOrigin.ts
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: Core 공개 Origin의 정확한 HTTP(S) 형식 검증
 */

/**
 * @description 환경 설정의 정확한 HTTP(S) 공개 Origin 검증
 * @param configured - 설정된 공개 Origin
 * @param production - 운영 HTTPS 필수 여부
 * @returns 검증된 공개 Origin
 * @throws 형식이 정확하지 않거나 운영에서 HTTPS가 아닐 때 오류
 */
const resolvePublicOrigin = (configured = 'http://127.0.0.1:4100', production = false): string => {
  const url = new URL(configured);
  if (url.origin !== configured || !['http:', 'https:'].includes(url.protocol)) {
    throw new Error('PUBLIC_ORIGIN must be an exact HTTP(S) origin');
  }
  if (production && url.protocol !== 'https:') throw new Error('PUBLIC_ORIGIN requires HTTPS');
  return configured;
};

export { resolvePublicOrigin };
