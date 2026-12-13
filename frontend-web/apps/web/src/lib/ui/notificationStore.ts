/**
 * 파일명: src/lib/ui/notificationStore.ts
 * 작성자: LSH
 * 갱신일: 2026-12-13
 * 설명: 요청 트리마다 생성하는 알림 큐의 상태 계약
 */

import { immer } from 'zustand/middleware/immer';
import type { StoreApi } from 'zustand/vanilla';
import { createStore } from 'zustand/vanilla';

/** 알림 항목 */
interface NotificationItem {
  /** 알림 식별자 */
  id: string;
  /** 사용자 표시 문구 */
  message: string;
  /** 알림 톤 */
  tone: 'error' | 'success';
}

/** 공용 알림 상태 */
interface NotificationState {
  /** 활성 알림 목록 */
  notificationList: NotificationItem[];
  /** 오류 알림 추가 */
  notifyError: (message: string) => void;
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
      notifyError: (message) =>
        set((stateDraft) => {
          stateDraft.notificationList.push({ id: crypto.randomUUID(), message, tone: 'error' });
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
