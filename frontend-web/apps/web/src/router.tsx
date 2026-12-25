/**
 * 파일명: src/router.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-16
 * 설명: Start 라우터 생성, 중앙 알림 및 성공한 조회의 선택적 재수화
 */

import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { createRouter, type Router, type RouterHistory } from '@tanstack/react-router';
import { getGlobalStartContext } from '@tanstack/react-start';
import type { StoreApi } from 'zustand/vanilla';
import { GET_SESSION } from './features/auth/authOperations.ts';
import { type ProtectedIssue, projectProtectedIssue } from './features/dashboard/projectProtectedIssue.ts';
import { dashboardIssueKeyList } from './features/dashboard/protectedIssueKey.ts';
import { acceptProfile, type Profile } from './features/settings/acceptProfile.ts';
import { GET_PROFILE } from './features/settings/profileOperations.ts';
import { acceptStats, type TaskStats } from './features/tasks/acceptStats.ts';
import { acceptTasks, type TaskList } from './features/tasks/acceptTasks.ts';
import { readTaskQuery, type TaskQuery } from './features/tasks/readTaskQuery.ts';
import { GET_STATS, LIST_TASKS } from './features/tasks/taskOperations.ts';
import { type HttpReply, transport } from './lib/api/client.ts';
import { extractApiError } from './lib/api/extractApiError.ts';
import { queryKey } from './lib/api/queryKey.ts';
import { readObject } from './lib/api/readObject.ts';
import { createIdentityChanges } from './lib/auth/session.ts';
import { readLandingMembership } from './lib/landingMembership.ts';
import type { NotificationState } from './lib/ui/notificationStore.ts';
import { createNotificationStore } from './lib/ui/notificationStore.ts';
import { routeTree } from './routeTree.gen.ts';

/** 재수화 목록 스냅샷 */
interface DashboardListSnapshot {
  /** 저장된 검색 조건 */
  query?: TaskQuery;
  /** 저장된 목록 응답 */
  payload: TaskList;
}

/** Core 라우터 계약 */
interface MyWebRouter extends Router<typeof routeTree, 'never', false, RouterHistory, RouterHydration> {}

/** 라우터 재수화 상태 */
interface RouterHydration {
  /** 승인된 목록 캐시 */
  routeQueryList: DashboardListSnapshot[];
  /** 랜딩 회원 표시 값 */
  landingMembership: boolean | null | undefined;
  /** 대시보드 통계 캐시 */
  dashboardStats: TaskStats | undefined;
  /** 대시보드 오류 캐시 */
  dashboardIssue: ProtectedIssue | undefined;
  /** 프로필 캐시 */
  profile: Profile | undefined;
}

/**
 * @description 서버와 브라우저 모두에서 작업별 판정을 통과한 값만 승인
 * @param cachedValue - 검증 전 캐시 값
 * @param accept - 조회 응답 판정
 * @returns 허용 속성만 추린 값 또는 캐시 미사용
 * @throws 없음
 */
const readSnapshot = <T,>(cachedValue: unknown, accept: (reply: HttpReply) => T): T | undefined => {
  if (cachedValue === undefined) return undefined;
  try {
    return accept({ status: 200, payload: cachedValue });
  } catch {
    return undefined;
  }
};

/**
 * @description 손상된 목록 한 건을 다른 필터의 캐시와 독립적으로 제외
 * @param value - 저장된 검색 조건과 응답
 * @returns 승인된 목록 스냅샷
 * @throws 없음
 */
const readListSnapshot = (value: unknown): DashboardListSnapshot | undefined => {
  try {
    const { query: cachedQuery, payload: cachedTasks } = readObject(value);
    const query = cachedQuery === undefined ? undefined : readTaskQuery(cachedQuery);
    if (query && Object.keys(readObject(cachedQuery)).length !== Object.keys(query).length) return undefined;
    return { query, payload: acceptTasks({ status: 200, payload: cachedTasks }, { query }) };
  } catch {
    return undefined;
  }
};

/**
 * @description 요청 트리 알림 스토어에 공통 오류 알람 추가
 * @param notificationStore - 요청 트리 알림 스토어
 * @param message - 사용자 표시 문구
 * @returns 없음
 * @throws 없음
 */
const notifyApiError = (notificationStore: StoreApi<NotificationState>, message: string): void => {
  notificationStore.getState().notifyError(message);
};

/**
 * @description 요청 또는 브라우저 초기화 단위의 라우터 인스턴스 생성
 * @returns 요청별 라우터
 * @throws 없음
 */
const getRouter = (): MyWebRouter => {
  const notificationStore = createNotificationStore();
  const queryClient = new QueryClient({
    queryCache: new QueryCache({
      onError: (error, query) => {
        const apiError = extractApiError(error);
        if (apiError.isCanceled || query.meta?.inlineError === true) return;
        notifyApiError(notificationStore, apiError.message);
      },
    }),
    mutationCache: new MutationCache({
      onError: (error, _variables, _context, mutation) => {
        const apiError = extractApiError(error);
        if (apiError.isCanceled) return;
        if (mutation.options.meta?.silentError === true && !apiError.isTransportError) return;
        notifyApiError(notificationStore, apiError.message);
      },
    }),
    defaultOptions: {
      queries: { staleTime: 30_000, retry: false },
      mutations: { retry: false },
    },
  });
  const membershipQueryKey = queryKey(GET_SESSION);
  const statsQueryKey = queryKey(GET_STATS);
  const profileQueryKey = queryKey(GET_PROFILE);
  const listQueryKey = queryKey(LIST_TASKS);
  const nonce = import.meta.env.SSR ? getGlobalStartContext()?.cspNonce : undefined;

  return createRouter({
    routeTree,
    context: {
      queryClient,
      apiClient: transport,
      identityChanges: createIdentityChanges(queryClient, notificationStore),
      notificationStore,
    },
    ssr: { nonce },
    /** @description 성공한 조회만 직렬화하고 상세·변경 상태·원시 오류 제외 */
    dehydrate: () => {
      const routeQueryList: DashboardListSnapshot[] = [];
      for (const [cacheKey, cachedTasks] of queryClient.getQueriesData({
        queryKey: listQueryKey,
        predicate: (query) => query.state.status === 'success',
      })) {
        const listKey = cacheKey[1];
        if (cacheKey.length > 2) continue;
        if (
          listKey !== undefined &&
          (!listKey || typeof listKey !== 'object' || !('query' in listKey) || Object.keys(listKey).length !== 1)
        )
          continue;
        const snapshot = readListSnapshot({ query: listKey?.query, payload: cachedTasks });
        if (snapshot) routeQueryList.push(snapshot);
      }
      const dashboardIssue = queryClient.getQueryData(dashboardIssueKeyList);
      return {
        routeQueryList,
        landingMembership: readLandingMembership(queryClient, membershipQueryKey),
        dashboardStats:
          queryClient.getQueryState(statsQueryKey)?.status === 'success'
            ? readSnapshot(queryClient.getQueryData(statsQueryKey), acceptStats)
            : undefined,
        dashboardIssue: dashboardIssue ? projectProtectedIssue(dashboardIssue) : undefined,
        profile:
          queryClient.getQueryState(profileQueryKey)?.status === 'success'
            ? readSnapshot(queryClient.getQueryData(profileQueryKey), acceptProfile)
            : undefined,
      };
    },
    /** @description 동일한 조회 키로 승인된 값만 새 요청 캐시에 복원 */
    hydrate: (snapshot) => {
      const { routeQueryList, landingMembership, dashboardStats, dashboardIssue, profile } = snapshot;
      if (typeof landingMembership === 'boolean' || landingMembership === null)
        queryClient.setQueryData(membershipQueryKey, landingMembership);
      const validStats = readSnapshot(dashboardStats, acceptStats);
      const validProfile = readSnapshot(profile, acceptProfile);
      if (validStats) queryClient.setQueryData(statsQueryKey, validStats);
      if (validProfile) queryClient.setQueryData(profileQueryKey, validProfile);
      if (dashboardIssue && typeof dashboardIssue === 'object')
        queryClient.setQueryData(dashboardIssueKeyList, projectProtectedIssue(dashboardIssue));
      if (!Array.isArray(routeQueryList)) return;
      for (const entry of routeQueryList) {
        const listSnapshot = readListSnapshot(entry);
        if (listSnapshot)
          queryClient.setQueryData(queryKey(LIST_TASKS, { query: listSnapshot.query }), listSnapshot.payload);
      }
    },
  });
};

export type { MyWebRouter };
export { getRouter };
