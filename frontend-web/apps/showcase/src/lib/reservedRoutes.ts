/**
 * 파일명: src/lib/reservedRoutes.ts
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 요청 라우팅 전에 비워 둘 Start RPC 주소
 */

/** @description 첫 경로 조각의 예약 네임스페이스 판별 */
function isServerFunctionPath(pathname: string): boolean {
  const end = pathname.indexOf('/', 1);
  const segment = end === -1 ? pathname : pathname.slice(0, end);
  try {
    const decoded = decodeURIComponent(segment);
    return decoded === '/_serverFn' || decoded.startsWith('/_serverFn/');
  } catch {
    return false;
  }
}

export { isServerFunctionPath };
