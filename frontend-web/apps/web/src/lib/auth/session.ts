/**
 * 파일명: src/lib/auth/session.ts
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 탭 간 신원 변경 통지와 요청별 캐시·알림 초기화
 */

import type { QueryClient } from '@tanstack/react-query';
import type { StoreApi } from 'zustand/vanilla';
import type { NotificationState } from '../ui/notificationStore.ts';

const AUTH_CHANNEL = 'myweb:identity';

/** 신원 변경 통지 계약 */
interface IdentityChanges {
  /** 현재 신원을 벗어나는 즉시 취소할 요청 신호 */
  getSignal: () => AbortSignal;
  /** 다른 문서의 변경 수신 등록 */
  subscribe: (onChange: () => void) => () => void;
  /** 현재 문서와 다른 문서의 상태 초기화 */
  notify: () => void;
}

/**
 * @description 탭마다 하나의 채널로 신원 변경 전파 및 본인 통지로 인한 이동 취소 방지
 * @param queryClient - 요청별 Query 캐시
 * @param notificationStore - 요청 트리 알림 스토어
 * @returns 신원 변경 통지 핸들
 * @throws 없음
 */
const createIdentityChanges = (
  queryClient: QueryClient,
  notificationStore: StoreApi<NotificationState>,
): IdentityChanges => {
  let authChannel: BroadcastChannel | undefined;
  let identityController = new AbortController();

  /**
   * @description 신원 교체 전 조회·저장 취소와 이전 상태 제거
   * @returns 없음
   * @throws 없음
   */
  const clearIdentity = (): void => {
    identityController.abort();
    identityController = new AbortController();
    queryClient.clear();
    notificationStore.getState().clearNotifications();
  };
  return {
    getSignal: () => identityController.signal,
    subscribe: (onChange: () => void): (() => void) => {
      const openedChannel = new BroadcastChannel(AUTH_CHANNEL);
      authChannel = openedChannel;
      openedChannel.onmessage = ({ data: messageData }) => {
        if (messageData !== 'changed') return;
        clearIdentity();
        onChange();
      };
      return () => {
        openedChannel.close();
        authChannel = undefined;
      };
    },
    notify: (): void => {
      clearIdentity();
      authChannel?.postMessage('changed');
    },
  };
};

export type { IdentityChanges };
export { createIdentityChanges };
