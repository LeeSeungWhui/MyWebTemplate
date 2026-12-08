/**
 * 파일명: src/routes/sample/crud/-loader.ts
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 정적 라우트의 무조회 로더
 */

import { z } from '../../../lib/schema';

const crudSearch = z.object({
  keyword: z.string().max(100).optional().catch(undefined),
  status: z.enum(['', '대기', '진행', '완료']).optional().catch(undefined),
  page: z.int().positive().optional().catch(undefined),
});

/** @description 클라이언트와 서버 모두에서 조회 없이 진입 */
function loadCrud(): void {}

export { crudSearch, loadCrud };
