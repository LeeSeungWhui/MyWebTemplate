/**
 * 파일명: src/routes/-loader.ts
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 공개 홈과 보호 셸에서 공유하는 회원 표시 캐시
 */

import { GET_SESSION } from '../features/auth/authOperations.ts';
import type { ApiRouteContext } from '../lib/api/client.ts';
import { extractApiError } from '../lib/api/extractApiError.ts';
import * as Api from '../lib/api/index.ts';
import { queryKey } from '../lib/api/queryKey.ts';

/**
 * @description 홈·보호 셸 진입 시 회원 표시만 적재하고 확인 불가는 별도로 구분
 * @param props - 라우터 요청 컨텍스트와 보호 경로 진입 여부
 * @returns 없음
 * @throws 조회 실패 시 네트워크 또는 권한 예외 전파
 */
const loadMembership = async ({
  context,
  requireFresh = false,
}: {
  context: ApiRouteContext;
  requireFresh?: boolean;
}): Promise<void> => {
  const sessionKey = queryKey(GET_SESSION);
  if (!requireFresh) {
    const cached = context.queryClient.getQueryCache().find({ queryKey: sessionKey });
    const staleTime = context.queryClient.getDefaultOptions().queries?.staleTime;
    if (
      cached?.state.status === 'success' &&
      typeof cached.state.data === 'boolean' &&
      typeof staleTime === 'number' &&
      !cached.isStaleByTime(staleTime)
    )
      return;
  }
  try {
    await Api.loadData(context, GET_SESSION);
  } catch (failure) {
    if (extractApiError(failure).isCanceled) throw failure;
    context.queryClient.setQueryData(sessionKey, null);
  }
};

export { loadMembership };
