/**
 * 파일명: src/features/auth/membershipCache.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 홈·보호 셸·SSR 복원이 공유하는 회원 표시 캐시
 */

import type { QueryClient } from '@tanstack/react-query';
import type { ApiRouteContext } from '../../lib/api/client.ts';
import { queryKey } from '../../lib/api/queryKey.ts';
import { GET_SESSION } from './authOperations.ts';

const sessionKey = queryKey(GET_SESSION);

/** 회원 표시 캐시의 허용 동작 */
interface MembershipCache {
  /** 회원 true, 게스트 false, 확인 불가 null, 미로드 undefined */
  read: (context: { queryClient: QueryClient }) => boolean | null | undefined;
  /** 다시 조회하지 않고 써도 되는 회원 표시 값의 존재 여부 */
  isFresh: (context: ApiRouteContext) => boolean;
  /** 확인 불가 표시 */
  storeUnknown: (context: ApiRouteContext) => void;
  /** 게스트로 확인된 뒤 이전 신원의 조회와 알림 제거 */
  clearIdentity: (context: ApiRouteContext) => void;
}

const membershipCache = Object.freeze<MembershipCache>({
  read: ({ queryClient }) => {
    if (queryClient.getQueryState(sessionKey)?.status !== 'success') return undefined;
    const membership = queryClient.getQueryData(sessionKey);
    return typeof membership === 'boolean' || membership === null ? membership : undefined;
  },
  isFresh: ({ queryClient }) => {
    const cached = queryClient.getQueryCache().find({ queryKey: sessionKey });
    const staleTime = queryClient.getDefaultOptions().queries?.staleTime;
    return (
      cached?.state.status === 'success' &&
      typeof cached.state.data === 'boolean' &&
      typeof staleTime === 'number' &&
      !cached.isStaleByTime(staleTime)
    );
  },
  storeUnknown: ({ queryClient }) => {
    queryClient.setQueryData(sessionKey, null);
  },
  clearIdentity: ({ queryClient, notificationStore }) => {
    queryClient.clear();
    notificationStore.getState().clearNotifications();
  },
});

export { membershipCache };
