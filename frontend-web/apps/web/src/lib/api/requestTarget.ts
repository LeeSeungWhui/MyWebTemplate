/**
 * 파일명: src/lib/api/requestTarget.ts
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 절대 Request URL에서 디코딩하지 않은 원본 요청 대상 추출
 */

import { readOriginPath } from './readOriginPath.ts';

/**
 * @description 절대 Request URL에서 디코딩하지 않고 origin-form 추출
 * @param url - 수신 Request의 절대 URL
 * @returns 검증된 원본 요청 대상 또는 거부 표시
 * @throws 없음
 */
const readRawTarget = (url: string): string | undefined => {
  const path = /^https?:\/\/[^\s/@?#\\]+(\/[^#]*)$/.exec(url)?.[1];
  if (path && readOriginPath(path)) return path;
  return undefined;
};

export { readRawTarget };
