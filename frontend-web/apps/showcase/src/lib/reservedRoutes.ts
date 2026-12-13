/**
 * 파일명: src/lib/reservedRoutes.ts
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 요청 라우팅 전에 비워 둘 Start RPC 주소
 */

/**
 * @description 첫 경로 조각의 예약 네임스페이스 판별
 * @param pathname - 검사할 요청 경로
 * @returns Start RPC 예약 경로 여부
 * @throws 없음
 */
const isServerFunctionPath = (pathname: string): boolean => {
  const end = pathname.indexOf('/', 1);
  const segment = end === -1 ? pathname : pathname.slice(0, end);
  try {
    const decodedSegment = decodeURIComponent(segment);
    return decodedSegment === '/_serverFn' || decodedSegment.startsWith('/_serverFn/');
  } catch {
    return false;
  }
};

export { isServerFunctionPath };
