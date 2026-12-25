/**
 * 파일명: src/features/sample/taskFilterValidation.ts
 * 작성자: LSH
 * 갱신일: 2026-12-16
 * 설명: 예제 업무 검색 조건 검사
 */

import { zod } from '../../lib/schema.ts';

const taskFilterValidation = zod.object({
  keyword: zod.catch(zod.string().check(zod.maxLength(100)), ''),
  status: zod.catch(zod.enum(['', '대기', '진행', '완료']), ''),
});

export { taskFilterValidation };
