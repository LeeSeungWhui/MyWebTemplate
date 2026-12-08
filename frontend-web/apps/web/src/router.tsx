/**
 * 파일명: src/router.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: Start 라우터 생성과 생성된 라우트 타입 등록
 */

import { QueryClient } from '@tanstack/react-query';
import { createRouter, type Router, type RouterHistory } from '@tanstack/react-router';
import { getGlobalStartContext } from '@tanstack/react-start';
import { webSessionOptions } from './features/auth/sessionQuery';
import { dashboardIssueKey, type ProtectedIssue } from './features/dashboard/protectedIssue';
import { createApiClient, type WebSession } from './lib/api/client';
import {
  dataTemplateStatsApiV1DashboardStatsGetQueryKey,
  getMyProfileApiV1ProfileMeGetQueryKey,
  listDataTemplatesApiV1DashboardGetQueryKey,
} from './lib/api/generated/@tanstack/react-query.gen';
import type {
  DashboardListResponse,
  DashboardStatsResponse,
  ProfileMeResponse,
} from './lib/api/generated/types.gen';
import { createIdentityChanges } from './lib/auth/session';
import { z } from './lib/schema';
import { routeTree } from './routeTree.gen';

declare module '@tanstack/react-router' {
  interface Register {
    router: MyWebRouter;
  }
}

const dashboardListKeySchema = z.object({
  query: z.object({
    q: z.string().optional(),
    status: z.string().optional(),
    page: z.int().optional(),
    size: z.int().optional(),
    sort: z.string().optional(),
  }),
});

type ListSnapshot = z.output<typeof dashboardListKeySchema> & { payload: DashboardListResponse };
type RouterHydration = {
  routeQueries: ListSnapshot[];
  webSession: WebSession | undefined;
  dashboardStats: DashboardStatsResponse | undefined;
  dashboardIssue: ProtectedIssue | undefined;
  profile: ProfileMeResponse | undefined;
};
type MyWebRouter = Router<typeof routeTree, 'never', false, RouterHistory, RouterHydration>;

/** @description 요청 또는 브라우저 초기화 단위의 라우터 인스턴스 생성 */
function getRouter(): MyWebRouter {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { staleTime: 30_000, retry: false },
    },
  });
  const apiClient = createApiClient();
  const sessionKey = webSessionOptions(apiClient).queryKey;
  const statsKey = dataTemplateStatsApiV1DashboardStatsGetQueryKey({ client: apiClient });
  const profileKey = getMyProfileApiV1ProfileMeGetQueryKey({ client: apiClient });
  const listKey = listDataTemplatesApiV1DashboardGetQueryKey({ client: apiClient });
  const nonce = import.meta.env.SSR ? getGlobalStartContext()?.cspNonce : undefined;

  return createRouter({
    routeTree,
    context: { queryClient, apiClient, identityChanges: createIdentityChanges(queryClient) },
    ssr: { nonce },
    /** @description 승인된 조회 캐시만 직렬화하고 변경 상태와 오류는 제외 */
    dehydrate: () => {
      const routeQueries: ListSnapshot[] = [];
      for (const [queryKey, payload] of queryClient.getQueriesData<DashboardListResponse>({
        queryKey: listKey,
        predicate: (query) => query.state.status === 'success',
      })) {
        if (payload) routeQueries.push({ ...dashboardListKeySchema.parse(queryKey[0]), payload });
      }
      return {
        routeQueries,
        webSession: queryClient.getQueryData<WebSession>(sessionKey),
        dashboardStats: queryClient.getQueryData<DashboardStatsResponse>(statsKey),
        dashboardIssue: queryClient.getQueryData<ProtectedIssue>(dashboardIssueKey),
        profile: queryClient.getQueryData<ProfileMeResponse>(profileKey),
      };
    },
    /** @description 동일한 생성 SDK 및 세션 키의 요청별 캐시 복원 */
    hydrate: ({ routeQueries, webSession, dashboardStats, dashboardIssue, profile }) => {
      if (webSession) queryClient.setQueryData(sessionKey, webSession);
      if (dashboardStats) queryClient.setQueryData(statsKey, dashboardStats);
      if (dashboardIssue) queryClient.setQueryData(dashboardIssueKey, dashboardIssue);
      if (profile) queryClient.setQueryData(profileKey, profile);
      for (const { query, payload } of routeQueries) {
        queryClient.setQueryData(
          listDataTemplatesApiV1DashboardGetQueryKey({ client: apiClient, query }),
          payload,
        );
      }
    },
  });
}

export { getRouter };
