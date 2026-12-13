/**
 * 파일명: src/features/auth/sessionQuery.ts
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 공개 랜딩용 비식별 회원 표시 쿼리
 */

import type { UseQueryOptions } from '@tanstack/react-query';
import { queryOptions } from '@tanstack/react-query';
import { readWebSession } from '../../lib/api/client';
import type { Client } from '../../lib/api/generated/client';
import type { LandingMembershipValue } from '../../lib/landingMembership';

/**
 * @description 세션 원문 대신 회원 표시 값만 공유하는 쿼리 옵션
 * @param clientOptions - 요청별 생성 SDK
 * @returns 랜딩 회원 표시 쿼리 옵션
 * @throws 없음
 */
const landingMembershipOptions = (clientOptions: {
  client: Client;
}): UseQueryOptions<
  LandingMembershipValue['membership'],
  Error,
  LandingMembershipValue['membership'],
  (string | undefined)[]
> =>
  queryOptions({
    queryKey: ['landing-membership', clientOptions.client.getConfig().baseUrl],
    queryFn: async ({ signal }) => {
      const sessionValue = await readWebSession(clientOptions.client, signal);
      return sessionValue === 'unavailable' ? null : sessionValue === 'member';
    },
  });

export { landingMembershipOptions };
