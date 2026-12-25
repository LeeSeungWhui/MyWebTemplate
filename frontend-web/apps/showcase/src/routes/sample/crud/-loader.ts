/**
 * 파일명: src/routes/sample/crud/-loader.ts
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: CRUD 검색 조건 스키마와 무조회 로더
 */

import { workItemFixtureObj } from '../../../fixtures/workItems.ts';
import { zod } from '../../../lib/schema.ts';

const crudSearch = zod.object({
  keyword: zod.catch(zod.optional(zod.string().check(zod.maxLength(100))), undefined),
  status: zod.catch(zod.optional(zod.enum(['', ...workItemFixtureObj.workStatusList])), undefined),
  page: zod.catch(zod.optional(zod.int().check(zod.positive())), undefined),
});

/**
 * @description 클라이언트와 서버 모두에서 조회 없이 진입
 * @returns 없음
 * @throws 없음
 */
const loadCrud = (): void => {};

export { crudSearch, loadCrud };
