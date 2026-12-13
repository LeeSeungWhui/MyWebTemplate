/**
 * 파일명: src/routes/sample/crud/-loader.ts
 * 작성자: LSH
 * 갱신일: 2026-12-13
 * 설명: CRUD 검색 조건 스키마와 무조회 로더
 */

import { z } from '../../../lib/schema';

const crudSearch = z.object({
  keyword: z.catch(z.optional(z.string().check(z.maxLength(100))), undefined),
  status: z.catch(z.optional(z.enum(['', '대기', '진행', '완료'])), undefined),
  page: z.catch(z.optional(z.int().check(z.positive())), undefined),
});

/**
 * @description 클라이언트와 서버 모두에서 조회 없이 진입
 * @returns 없음
 * @throws 없음
 */
const loadCrud = (): void => {};

export { crudSearch, loadCrud };
