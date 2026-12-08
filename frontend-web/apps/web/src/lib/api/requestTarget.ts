/**
 * 파일명: src/lib/api/requestTarget.ts
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: Core 공개 Origin 및 URL 정규화 전 요청 대상 계약
 */

const SERVER_FUNCTION_PREFIX = '/_serverFn';

/** @description 환경 설정의 정확한 HTTP(S) 공개 Origin 검증 */
function resolvePublicOrigin(configured = 'http://127.0.0.1:4100', production = false): string {
  const url = new URL(configured);
  if (url.origin !== configured || !['http:', 'https:'].includes(url.protocol)) {
    throw new Error('PUBLIC_ORIGIN must be an exact HTTP(S) origin');
  }
  if (production && url.protocol !== 'https:') throw new Error('PUBLIC_ORIGIN requires HTTPS');
  return configured;
}

/** @description 프래그먼트나 비정규 경로가 없는 원본 origin-form에서 경로 추출 */
function readOriginPath(target: string): string | undefined {
  const queryOffset = target.indexOf('?');
  const path = queryOffset < 0 ? target : target.slice(0, queryOffset);
  if (
    path.startsWith('/') &&
    !path.includes('//') &&
    !path.includes('..') &&
    !/(?:^|\/)\.(?:\/|$)|\\|%(?:2e|2f|5c|25)/i.test(path) &&
    !/[^!-~]|#/.test(target)
  ) {
    return path;
  }
  return undefined;
}

/** @description 라우팅 이전 원본 경로 및 예약 서버 함수 네임스페이스 거부 */
function rawTargetRejection(target: string): 400 | 404 | undefined {
  const path = readOriginPath(target);
  if (!path) return 400;

  const separator = path.indexOf('/', 1);
  const firstSegment = separator < 0 ? path : path.slice(0, separator);
  try {
    if (decodeURIComponent(firstSegment) === SERVER_FUNCTION_PREFIX) return 404;
  } catch {
    return 400;
  }
  return undefined;
}

/** @description 절대 Request URL에서 디코딩하지 않고 origin-form 추출 */
function readRawTarget(url: string): string | undefined {
  const path = /^https?:\/\/[^\s/@?#\\]+(\/[^#]*)$/.exec(url)?.[1];
  if (path && readOriginPath(path)) return path;
  return undefined;
}

export { rawTargetRejection, readRawTarget, resolvePublicOrigin, SERVER_FUNCTION_PREFIX };
