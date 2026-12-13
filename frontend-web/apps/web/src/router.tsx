/**
 * 파일명: src/router.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-13
 * 설명: Start 라우터 생성, 중앙 오류 알람 및 안전한 초기 상태 투영
 */

import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { createRouter, type Router, type RouterHistory } from '@tanstack/react-router';
import { getGlobalStartContext } from '@tanstack/react-start';
import type { StoreApi } from 'zustand/vanilla';
import { landingMembershipOptions } from './features/auth/sessionQuery';
import type { ProtectedIssue } from './features/dashboard/projectProtectedIssue';
import { dashboardIssueKeyList } from './features/dashboard/protectedIssueKey';
import { createApiClient } from './lib/api/client';
import { extractApiError } from './lib/api/extractApiError';
import {
  dataTemplateStatsApiV1DashboardStatsGetQueryKey,
  getMyProfileApiV1ProfileMeGetQueryKey,
  listDataTemplatesApiV1DashboardGetQueryKey,
} from './lib/api/generated/@tanstack/react-query.gen';
import type {
  DashboardListResponse,
  DashboardStatsResponse,
  ListDataTemplatesApiV1DashboardGetData,
  ProfileMeResponse,
} from './lib/api/generated/types.gen';
import { createIdentityChanges } from './lib/auth/session';
import { readLandingMembership } from './lib/landingMembership';
import { z } from './lib/schema';
import type { NotificationState } from './lib/ui/notificationStore';
import { createNotificationStore } from './lib/ui/notificationStore';
import { routeTree } from './routeTree.gen';

const dashboardListKeySchema = z.object({
  query: z.object({
    q: z.string().optional(),
    status: z.string().optional(),
    page: z.int().optional(),
    size: z.int().optional(),
    sort: z.string().optional(),
  }),
});

/** 재수화 목록 스냅샷 */
interface DashboardListSnapshot {
  /** 저장된 검색 조건 */
  query: ListDataTemplatesApiV1DashboardGetData['query'];
  /** 저장된 목록 응답 */
  payload: DashboardListResponse;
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
  dashboardStats: DashboardStatsResponse | undefined;
  /** 대시보드 오류 캐시 */
  dashboardIssue: ProtectedIssue | undefined;
  /** 프로필 캐시 */
  profile: ProfileMeResponse | undefined;
}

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
  const apiClient = createApiClient();
  const membershipQueryKey = landingMembershipOptions({ client: apiClient }).queryKey;
  const statsQueryKey = dataTemplateStatsApiV1DashboardStatsGetQueryKey({ client: apiClient });
  const profileQueryKey = getMyProfileApiV1ProfileMeGetQueryKey({ client: apiClient });
  const listQueryKey = listDataTemplatesApiV1DashboardGetQueryKey({ client: apiClient });
  const nonce = import.meta.env.SSR ? getGlobalStartContext()?.cspNonce : undefined;

  return createRouter({
    routeTree,
    context: {
      queryClient,
      apiClient,
      identityChanges: createIdentityChanges(queryClient, notificationStore),
      notificationStore,
    },
    ssr: { nonce },
    /** @description 승인된 조회 캐시만 직렬화하고 변경 상태와 오류는 제외 */
    dehydrate: () => {
      const routeQueryList: DashboardListSnapshot[] = [];
      for (const [cachedQueryKey, cachedPayload] of queryClient.getQueriesData<DashboardListResponse>({
        queryKey: listQueryKey,
        predicate: (query) => query.state.status === 'success',
      })) {
        if (!cachedPayload) continue;
        const listKeyObj = dashboardListKeySchema.parse(cachedQueryKey[0]);
        routeQueryList.push({ query: listKeyObj.query, payload: cachedPayload });
      }
      return {
        routeQueryList,
        landingMembership: readLandingMembership(queryClient, membershipQueryKey),
        dashboardStats: queryClient.getQueryData<DashboardStatsResponse>(statsQueryKey),
        dashboardIssue: queryClient.getQueryData<ProtectedIssue>(dashboardIssueKeyList),
        profile: queryClient.getQueryData<ProfileMeResponse>(profileQueryKey),
      };
    },
    /** @description 동일한 생성 SDK 및 회원 표시 키의 요청별 캐시 복원 */
    hydrate: ({ routeQueryList, landingMembership, dashboardStats, dashboardIssue, profile }) => {
      if (landingMembership !== undefined) queryClient.setQueryData(membershipQueryKey, landingMembership);
      if (dashboardStats) queryClient.setQueryData(statsQueryKey, dashboardStats);
      if (dashboardIssue) queryClient.setQueryData(dashboardIssueKeyList, dashboardIssue);
      if (profile) queryClient.setQueryData(profileQueryKey, profile);
      for (const { query: listQuery, payload: listPayload } of routeQueryList) {
        queryClient.setQueryData(
          listDataTemplatesApiV1DashboardGetQueryKey({ client: apiClient, query: listQuery }),
          listPayload,
        );
      }
    },
  });
};

export type { MyWebRouter };
export { getRouter };
