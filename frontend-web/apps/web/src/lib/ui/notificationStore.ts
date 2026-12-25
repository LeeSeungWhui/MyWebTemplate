/**
 * 파일명: src/lib/ui/notificationStore.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 요청 트리마다 생성하는 알림 큐의 상태 계약
 */

import { immer } from 'zustand/middleware/immer';
import type { StoreApi } from 'zustand/vanilla';
import { createStore } from 'zustand/vanilla';
import { TOAST_POSITIONS } from './toastPositions.ts';

/** 중앙 알람으로 알릴 오류 */
interface ErrorNotice {
  /** 오류 코드 */
  code: string;
  /** 서버가 보낸 사용자 문구 */
  message: string;
  /** 요청 추적 식별자 */
  requestId?: string;
}

/** 알림 항목 */
interface NotificationItem {
  /** 알림 식별자 */
  id: string;
  /** 사용자 표시 문구 */
  message: string;
  /** 알림 톤 */
  tone: 'error' | 'success';
  /** 오류 알림의 오류 코드 */
  code?: string;
  /** 오류 알림의 요청 추적 식별자 */
  requestId?: string;
}

/** 공용 알림 상태 */
interface NotificationState {
  /** 활성 알림 목록 */
  notificationList: NotificationItem[];
  /** 오류 알림 추가. 코드와 문구가 같은 알림이 보이면 요청 식별자만 교체하고, 밀려나 가려졌으면 다시 표시 */
  notifyError: (notice: ErrorNotice) => void;
  /** 성공 알림 추가 */
  notifySuccess: (message: string) => void;
  /** 식별자 알림 제거 */
  dismissNotification: (id: string) => void;
  /** 전체 알림 제거 */
  clearNotifications: () => void;
}

/**
 * @description 요청 트리마다 독립적인 알림 큐 생성
 * @returns 요청 격리 알림 스토어
 * @throws 없음
 */
const createNotificationStore = (): StoreApi<NotificationState> => {
  return createStore<NotificationState>()(
    immer((set) => ({
      notificationList: [],
      notifyError: ({ code, message, requestId }) =>
        set((stateDraft) => {
          const { notificationList } = stateDraft;
          const repeatedIndex = notificationList.findIndex(
            (notification) => notification.code === code && notification.message === message,
          );
          if (repeatedIndex >= 0 && repeatedIndex >= notificationList.length - TOAST_POSITIONS.length) {
            notificationList[repeatedIndex].requestId = requestId;
            return;
          }
          if (repeatedIndex >= 0) notificationList.splice(repeatedIndex, 1);
          notificationList.push({ id: crypto.randomUUID(), message, tone: 'error', code, requestId });
        }),
      notifySuccess: (message) =>
        set((stateDraft) => {
          stateDraft.notificationList.push({ id: crypto.randomUUID(), message, tone: 'success' });
        }),
      dismissNotification: (id) =>
        set((stateDraft) => {
          stateDraft.notificationList = stateDraft.notificationList.filter((notification) => notification.id !== id);
        }),
      clearNotifications: () =>
        set((stateDraft) => {
          stateDraft.notificationList = [];
        }),
    })),
  );
};

export type { NotificationState };
export { createNotificationStore };
