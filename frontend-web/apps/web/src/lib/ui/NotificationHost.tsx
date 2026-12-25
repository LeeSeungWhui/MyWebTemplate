/**
 * 파일명: src/lib/ui/NotificationHost.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 요청 트리 알림 큐와 동시 뮤테이션 로딩 표시
 */

import { Loading } from '@myweb/ui/Loading';
import { Toast } from '@myweb/ui/Toast';
import { useIsMutating } from '@tanstack/react-query';
import { createContext, type JSX, useContext } from 'react';
import { useStore } from 'zustand';
import type { StoreApi } from 'zustand/vanilla';
import { describeApiError } from '../api/describeApiError.ts';
import type { NotificationState } from './notificationStore.ts';
import { TOAST_POSITIONS } from './toastPositions.ts';

/** 알림 호스트 계약 */
interface NotificationHostProps {
  /** 요청 트리 알림 스토어 */
  notificationStore: StoreApi<NotificationState>;
}

const NotificationContext = createContext<StoreApi<NotificationState> | null>(null);

/**
 * @description 가장 가까운 요청 트리에서 알림 저장소 조회
 * @returns 요청별 알림 저장소
 * @throws 알림 호스트가 없는 경우 오류
 */
const useNotificationStore = (): StoreApi<NotificationState> => {
  const notificationStore = useContext(NotificationContext);
  if (!notificationStore) throw new Error('Missing notification provider');
  return notificationStore;
};

/**
 * @description 활성 알림과 동시 뮤테이션 로딩 표시
 * @returns 알림 목록과 로딩 표시 요소
 * @throws 없음
 */
const NotificationViewport = (): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */
  const notificationStore = useNotificationStore();
  const visibleNotificationList = useStore(
    notificationStore,
    (notificationState) => notificationState.notificationList,
  );
  const dismissNotification = useStore(notificationStore, (notificationState) => notificationState.dismissNotification);

  /* 2. 서버 데이터 ================================================================================================================ */
  const activeMutationCount = useIsMutating({
    predicate: (mutation) => Boolean(mutation.options.meta?.showLoading),
  });

  /* 3. UI·폼 ====================================================================================================================== */

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <>
      {visibleNotificationList.slice(-TOAST_POSITIONS.length).map((notification, notificationIndex) => (
        <Toast
          key={notification.id}
          message={notification.tone === 'error' ? describeApiError(notification) : notification.message}
          tone={notification.tone}
          position={TOAST_POSITIONS[notificationIndex]}
          onClose={() => dismissNotification(notification.id)}
        />
      ))}
      {activeMutationCount > 0 && (
        <div className="fixed bottom-4 left-4 z-30 rounded-lg border border-line bg-surface p-3 shadow-xl">
          <Loading label="처리 중입니다." />
        </div>
      )}
    </>
  );
};

/**
 * @description 요청 트리 알림 스토어를 하위 트리에 전달
 * @param props - 요청 트리 알림 스토어
 * @returns 알림 Provider와 표시 호스트
 * @throws 없음
 */
const NotificationHost = ({ notificationStore }: NotificationHostProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <NotificationContext.Provider value={notificationStore}>
      <NotificationViewport />
    </NotificationContext.Provider>
  );
};

export type { NotificationHostProps };
export { NotificationHost };
