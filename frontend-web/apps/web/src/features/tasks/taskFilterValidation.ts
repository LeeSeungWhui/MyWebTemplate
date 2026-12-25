/**
 * 파일명: src/features/tasks/taskFilterValidation.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 업무 검색 입력 검사
 */

import { zod } from '../../lib/schema.ts';
import { taskKeywordSchema } from './taskKeywordSchema.ts';
import { taskStatusSchema } from './taskStatusSchema.ts';

const taskFilterValidation = zod.object({
  keyword: taskKeywordSchema,
  taskSt: zod.union([zod.literal(''), taskStatusSchema]),
  pageSize: zod.string().regex(/^(?:[1-9]|[1-4]\d|50)$/, '페이지당 업무 수는 1 이상 50 이하로 선택해 주세요.'),
});

export { taskFilterValidation };
