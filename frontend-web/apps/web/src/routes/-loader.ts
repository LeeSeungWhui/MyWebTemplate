/**
 * 파일명: src/routes/-loader.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 공개 홈과 보호 셸에서 공유하는 회원 표시 캐시
 */

import * as Api from '../api/index.ts';
import { GET_SESSION } from '../features/auth/authOperations.ts';
import { membershipCache } from '../features/auth/membershipCache.ts';
import type { ApiRouteContext } from '../lib/api/client.ts';
import { extractApiError } from '../lib/api/extractApiError.ts';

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
  if (!requireFresh && membershipCache.isFresh(context)) return;
  try {
    await Api.loadData(context, GET_SESSION);
  } catch (failure) {
    if (extractApiError(failure).isCanceled) throw failure;
    membershipCache.storeUnknown(context);
  }
};

export { loadMembership };
