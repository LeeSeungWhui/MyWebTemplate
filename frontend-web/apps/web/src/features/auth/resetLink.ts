/**
 * 파일명: src/features/auth/resetLink.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 재설정 토큰 읽기 및 현재 방문 기록 정리
 */

/** 재설정 링크 정리 대상 방문 기록 */
interface ResetHistory {
  /** 현재 방문 기록 상태 */
  state: unknown;
  /** 현재 항목 URL 치환 */
  replaceState: (state: unknown, title: string, url: string) => void;
}

/**
 * @description 메일 링크의 fragment에서만 토큰을 읽고 현재 방문 기록에서 즉시 삭제
 * @param url - 현재 문서 URL
 * @param history - 현재 방문 기록 핸들
 * @returns 읽은 재설정 토큰 또는 부재 표시
 * @throws 없음
 */
const consumeResetLink = (url: URL, history: ResetHistory): string | null => {
  const fragment = new URLSearchParams(url.hash.slice(1));
  const resetToken = fragment.get('token');
  if (resetToken !== null) {
    fragment.delete('token');
    url.hash = fragment.toString();
    history.replaceState(history.state, '', url.pathname + url.search + url.hash);
  }
  return resetToken;
};

export { consumeResetLink };
