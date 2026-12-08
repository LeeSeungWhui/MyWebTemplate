/**
 * 파일명: src/features/auth/sessionQuery.ts
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 공개 랜딩용 신원 비포함 쿼리
 */

import { queryOptions } from '@tanstack/react-query';
import { readWebSession } from '../../lib/api/client';
import type { Client } from '../../lib/api/generated/client';

/** @description 동일 요청에서 읽은 세션 상태만 공유하는 쿼리 */
function webSessionOptions(client: Client) {
  return queryOptions({
    queryKey: ['web-session', client.getConfig().baseUrl],
    queryFn: ({ signal }) => readWebSession(client, signal),
  });
}

export { webSessionOptions };
