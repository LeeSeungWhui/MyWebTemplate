/**
 * 파일명: src/features/auth/createResetLinkStore.ts
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 재설정 링크의 토큰을 주소에서 메모리로 한 번만 옮기는 저장소
 */

import { consumeResetLink } from './resetLink.ts';

/** useSyncExternalStore에 연결하는 재설정 링크 저장소 */
interface ResetLinkStore {
  /** 첫 구독에서 주소의 토큰을 가져오고 지움 */
  subscribe: (onChange: () => void) => () => void;
  /** 토큰. null은 토큰이 없는 링크, undefined는 아직 확인하지 않았거나 이미 사용한 상태 */
  getResetToken: () => string | null | undefined;
  /** 사용이 끝난 토큰 폐기 */
  discard: () => void;
}

/**
 * @description 화면 하나가 소유하는 재설정 링크 저장소. 서버 렌더에서는 구독하지 않으므로 확인 전 상태로 남음
 * @returns 구독·조회·폐기 동작
 * @throws 없음
 */
const createResetLinkStore = (): ResetLinkStore => {
  const listenerList = new Set<() => void>();
  let hasOpened = false;
  let resetToken: string | null | undefined;

  /**
   * @description 구독 중인 화면에 토큰 상태 변경 통지
   * @returns 없음
   * @throws 없음
   */
  const publish = (): void => {
    for (const onChange of listenerList) onChange();
  };

  return {
    subscribe: (onChange) => {
      listenerList.add(onChange);
      if (!hasOpened) {
        hasOpened = true;
        resetToken = consumeResetLink(new URL(window.location.href), window.history) || null;
        publish();
      }
      return () => void listenerList.delete(onChange);
    },
    getResetToken: () => resetToken,
    discard: () => {
      resetToken = undefined;
      publish();
    },
  };
};

export type { ResetLinkStore };
export { createResetLinkStore };
