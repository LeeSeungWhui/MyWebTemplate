/**
 * 파일명: src/features/tasks/taskValidation.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 업무 편집 입력과 금액 변환
 */

import { zod } from '../../lib/schema.ts';
import { taskStatusSchema } from './taskStatusSchema.ts';

const taskValidation = zod.object({
  taskNm: zod.string().trim().min(1, '제목을 입력해 주세요.').max(200, '제목은 200자까지 입력할 수 있습니다.'),
  taskDesc: zod.string().trim(),
  taskSt: zod.string().pipe(taskStatusSchema),
  taskAmt: zod.string().trim().transform(Number).pipe(zod.number('유효한 금액을 입력해 주세요.')),
});

/** 저장 시 검증이 끝난 업무 입력 */
interface TaskInput extends zod.output<typeof taskValidation> {}

export type { TaskInput };
export { taskValidation };
