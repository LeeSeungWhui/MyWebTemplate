/**
 * 파일명: src/lib/api/rawTargetRejection.ts
 * 작성자: LSH
 * 갱신일: 2026-12-13
 * 설명: 라우팅 이전 원본 대상과 예약 서버 함수 네임스페이스 거부
 */

import { readOriginPath } from './readOriginPath.ts';

const SERVER_FUNCTION_PREFIX = '/_serverFn';

/**
 * @description 라우팅 이전 원본 경로 및 예약 서버 함수 네임스페이스 거부
 * @param requestTarget - 원본 요청 대상
 * @returns 거부 HTTP 상태 또는 통과 표시
 * @throws 없음
 */
const rawTargetRejection = (requestTarget: string): 400 | 404 | undefined => {
  const path = readOriginPath(requestTarget);
  if (!path) return 400;

  const separator = path.indexOf('/', 1);
  const firstSegment = separator < 0 ? path : path.slice(0, separator);
  try {
    if (decodeURIComponent(firstSegment) === SERVER_FUNCTION_PREFIX) return 404;
  } catch {
    return 400;
  }
  return undefined;
};

export { rawTargetRejection };
