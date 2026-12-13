/**
 * 파일명: src/features/auth/resetLink.ts
 * 작성자: LSH
 * 갱신일: 2026-12-12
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
 * @description fragment 우선, 구 query 호환 및 두 위치에서 자격 삭제
 * @param url - 현재 문서 URL
 * @param history - 현재 방문 기록 핸들
 * @returns 읽은 재설정 토큰 또는 부재 표시
 * @throws 없음
 */
const consumeResetLink = (url: URL, history: ResetHistory): string | null => {
  const fragment = new URLSearchParams(url.hash.slice(1));
  const fragmentToken = fragment.get('token');
  const queryToken = url.searchParams.get('token');
  if (fragmentToken !== null || queryToken !== null) {
    if (fragmentToken !== null) {
      fragment.delete('token');
      url.hash = fragment.toString();
    }
    url.searchParams.delete('token');
    history.replaceState(history.state, '', url.pathname + url.search + url.hash);
  }
  return fragmentToken ?? queryToken;
};

export { consumeResetLink };
