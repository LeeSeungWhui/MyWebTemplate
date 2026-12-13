/**
 * 파일명: src/features/dashboard/projectProtectedIssue.ts
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 보호 조회 실패의 비민감 직렬화 형태
 */

/** 보호 조회 실패 표시 계약 */
interface ProtectedIssue {
  /** 사전 정의한 BFF 오류 코드 */
  code?: string;
  /** UUID 형식 요청 식별자 */
  requestId?: string;
  /** 사용자에게 표시 가능한 백엔드 문구 */
  message?: string;
}

/** 원본 오류에서 읽을 수 있는 후보 값 */
interface ProtectedIssueSource {
  /** BFF 오류 코드 후보 */
  code?: unknown;
  /** 요청 식별자 후보 */
  requestId?: unknown;
  /** 사용자 표시 문구 후보 */
  message?: unknown;
}

/**
 * @description 원본 오류에서 사전 정의한 BFF 코드와 UUID 요청 ID, 안전한 문구만 추출
 * @param error - 라우터 로더가 전달한 원인 불명 예외
 * @returns 직렬화 가능한 보호 조회 실패 표시
 * @throws 없음
 */
const projectProtectedIssue = (error: unknown): ProtectedIssue => {
  if (typeof error !== 'object' || error === null) return {};
  const sourceObj = error as ProtectedIssueSource;
  const codeCandidate = typeof sourceObj.code === 'string' ? sourceObj.code.trim() : '';
  const code = /^BFF_(?:[45]\d{2}|AUTH_REQUIRED)$/.test(codeCandidate) ? codeCandidate : undefined;
  const requestIdCandidate = typeof sourceObj.requestId === 'string' ? sourceObj.requestId : '';
  const requestId = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/.test(requestIdCandidate)
    ? requestIdCandidate
    : undefined;
  const messageCandidate = typeof sourceObj.message === 'string' ? sourceObj.message.trim() : '';
  const hasSafeMessage =
    messageCandidate.length > 0 &&
    messageCandidate.length <= 200 &&
    /[가-힣]/.test(messageCandidate) &&
    !/[<>\r\n]/.test(messageCandidate);
  return { code, requestId, message: hasSafeMessage ? messageCandidate : undefined };
};

export type { ProtectedIssue };
export { projectProtectedIssue };
