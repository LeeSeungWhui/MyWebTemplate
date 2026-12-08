/**
 * 파일명: src/routes/-loader.ts
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 공개 홈의 자격 없는 세션 표시 캐시 채우기
 */

import { webSessionOptions } from '../features/auth/sessionQuery';
import type { ApiRouteContext } from '../lib/api/client';

/** @description 홈 방문 시 로그인 여부만 요청하고 라우트 데이터는 반환하지 않음 */
async function loadHome({ context }: { context: ApiRouteContext }): Promise<void> {
  await context.queryClient.ensureQueryData(webSessionOptions(context.apiClient));
}

export { loadHome };
