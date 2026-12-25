/**
 * 파일명: src/features/tasks/taskStatusSchema.ts
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 업무 상태 입력과 검색에 허용하는 코드
 */

import { zod } from '../../lib/schema.ts';

const taskStatusSchema = zod.enum(['ready', 'pending', 'running', 'done', 'failed']);

export { taskStatusSchema };
