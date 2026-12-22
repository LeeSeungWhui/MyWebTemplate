/**
 * 파일명: src/lib/landingMembership.ts
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 직렬화 가능한 랜딩 회원 표시 값의 읽기 전용 투영
 */

import type { QueryClient, QueryKey } from '@tanstack/react-query';

/** 랜딩 회원 표시 값 */
interface LandingMembershipValue {
  /** 회원이면 true, 게스트면 false, 확인 불가면 null */
  membership: boolean | null;
}

/**
 * @description 캐시에서 세션 원문이 아닌 회원 표시 값만 읽기
 * @param queryClient - 요청별 Query 캐시
 * @param membershipQueryKey - 랜딩 회원 표시 쿼리 키
 * @returns 회원 표시 값 또는 미로드 표시
 * @throws 없음
 */
const readLandingMembership = (
  queryClient: QueryClient,
  membershipQueryKey: QueryKey,
): LandingMembershipValue['membership'] | undefined => {
  if (queryClient.getQueryState(membershipQueryKey)?.status !== 'success') return undefined;
  const membership = queryClient.getQueryData(membershipQueryKey);
  return typeof membership === 'boolean' || membership === null ? membership : undefined;
};

export type { LandingMembershipValue };
export { readLandingMembership };
