/**
 * 파일명: src/routes/-loader.ts
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 공개 홈의 자격 없는 회원 표시 캐시 채우기
 */

import { landingMembershipOptions } from '../features/auth/sessionQuery';
import * as Api from '../lib/api';
import type { ApiRouteContext } from '../lib/api/client';

/**
 * @description 홈 방문 시 로그인 여부만 요청하고 라우트 데이터는 반환하지 않음
 * @param props - 라우터 요청 컨텍스트
 * @returns 없음
 * @throws 조회 실패 시 네트워크 또는 권한 예외 전파
 */
const loadHome = async ({ context }: { context: ApiRouteContext }): Promise<void> => {
  await Api.loadData(context, landingMembershipOptions);
};

export { loadHome };
