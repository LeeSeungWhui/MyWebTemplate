/**
 * 파일명: src/lib/api/readOriginPath.ts
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 원본 origin-form 요청 대상에서 비정규 경로를 거부하는 검사
 */

/**
 * @description 프래그먼트나 비정규 경로가 없는 원본 origin-form에서 경로 추출
 * @param requestTarget - 원본 요청 대상
 * @returns 허용된 경로 또는 거부 표시
 * @throws 없음
 */
const readOriginPath = (requestTarget: string): string | undefined => {
  const queryOffset = requestTarget.indexOf('?');
  const path = queryOffset < 0 ? requestTarget : requestTarget.slice(0, queryOffset);
  if (
    path.startsWith('/') &&
    !path.includes('//') &&
    !path.includes('..') &&
    !/(?:^|\/)\.(?:\/|$)|\\|%(?:2e|2f|5c|25)/i.test(path) &&
    !/[^!-~]|#/.test(requestTarget)
  ) {
    return path;
  }
  return undefined;
};

export { readOriginPath };
