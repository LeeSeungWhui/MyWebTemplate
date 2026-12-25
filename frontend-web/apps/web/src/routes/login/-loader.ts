/**
 * 파일명: src/routes/login/-loader.ts
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 조회가 필요 없는 로그인과 내부 복귀 검색 계약
 */

import { zod } from '../../lib/schema.ts';

const loginSearchSchema = zod.object({
  returnTo: zod.string().optional().catch(undefined),
  next: zod.string().optional().catch(undefined),
});

/**
 * @description 로그인 화면의 서버 데이터 사전 조회 없음
 * @returns 없음
 * @throws 없음
 */
const loadLogin = (): void => {};

export { loadLogin, loginSearchSchema };
