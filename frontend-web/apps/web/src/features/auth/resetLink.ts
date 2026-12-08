/**
 * 파일명: src/features/auth/resetLink.ts
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 재설정 토큰 읽기 및 현재 방문 기록 정리
 */

type ResetHistory = {
  state: unknown;
  replaceState: (state: unknown, title: string, url: string) => void;
};

/** @description fragment 우선, 구 query 호환 및 두 위치에서 자격 삭제 */
function consumeResetLink(url: URL, history: ResetHistory): string | null {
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
}

export { consumeResetLink };
