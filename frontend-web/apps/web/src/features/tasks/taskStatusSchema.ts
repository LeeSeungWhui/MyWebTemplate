/**
 * 파일명: src/features/tasks/taskStatusSchema.ts
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 업무 상태 입력과 검색에 허용하는 코드
 */

import { zod } from '../../lib/schema.ts';
import { taskStatusList } from './taskStatusList.ts';

const taskStatusSchema = zod.enum(taskStatusList);

export { taskStatusSchema };
