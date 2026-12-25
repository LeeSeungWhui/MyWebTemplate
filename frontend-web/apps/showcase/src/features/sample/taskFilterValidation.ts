/**
 * 파일명: src/features/sample/taskFilterValidation.ts
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 예제 업무 검색 조건 검사
 */

import { workItemFixtureObj } from '../../fixtures/workItems.ts';
import { zod } from '../../lib/schema.ts';

const taskFilterValidation = zod.object({
  keyword: zod.catch(zod.string().check(zod.maxLength(100)), ''),
  status: zod.catch(zod.enum(['', ...workItemFixtureObj.workStatusList]), ''),
});

export { taskFilterValidation };
