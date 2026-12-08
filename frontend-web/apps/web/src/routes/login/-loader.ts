/**
 * 파일명: src/routes/login/-loader.ts
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 조회가 필요 없는 로그인과 내부 복귀 검색 계약
 */

import { z } from '../../lib/schema';

const loginSearchSchema = z.object({
  returnTo: z.string().optional().catch(undefined),
  next: z.string().optional().catch(undefined),
});

/** @description 로그인 화면은 서버 데이터 사전 조회 없음 */
function loadLogin(): void {}

export { loadLogin, loginSearchSchema };
