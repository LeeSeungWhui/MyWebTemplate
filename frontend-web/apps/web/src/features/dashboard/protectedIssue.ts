/**
 * 파일명: src/features/dashboard/protectedIssue.ts
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 보호 조회 실패의 비민감 직렬화 형태
 */

type ProtectedIssue = { code?: string; requestId?: string };
const dashboardIssueKey = ['dashboard-load-issue'];

/** @description 원본 오류에서 사전 정의한 BFF 코드와 UUID 요청 ID만 추출 */
function safeProtectedIssue(error: unknown): ProtectedIssue {
  if (typeof error !== 'object' || error === null) return {};
  const code =
    'code' in error &&
    typeof error.code === 'string' &&
    /^BFF_(?:[45]\d{2}|AUTH_REQUIRED)$/.test(error.code)
      ? error.code
      : undefined;
  const requestId =
    'requestId' in error &&
    typeof error.requestId === 'string' &&
    /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/.test(error.requestId)
      ? error.requestId
      : undefined;
  return { code, requestId };
}

export type { ProtectedIssue };
export { dashboardIssueKey, safeProtectedIssue };
