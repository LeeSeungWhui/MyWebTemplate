/**
 * 파일명: src/features/tasks/taskValidation.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 업무 편집 입력의 검사와 금액 정리
 * 저장된 금액은 입력 상한보다 길 수 있어 여기서는 형식만 본다. 새로 입력한 금액의 자릿수는 편집 폼이 저장된 값과 비교해 검사한다.
 */

import { isDecimal } from '../../lib/isDecimal.ts';
import { parseDecimal } from '../../lib/parseDecimal.ts';
import { zod } from '../../lib/schema.ts';
import { invalidAmountMessage } from './invalidAmountMessage.ts';
import { taskStatusSchema } from './taskStatusSchema.ts';

const taskValidation = zod.object({
  taskNm: zod.string().trim().min(1, '제목을 입력해 주세요.').max(200, '제목은 200자까지 입력할 수 있습니다.'),
  taskDesc: zod.string().trim(),
  taskSt: zod.string().pipe(taskStatusSchema),
  taskAmt: zod.string().transform((amount, refinementContext) => {
    const decimal = parseDecimal(amount) ?? amount.trim();
    if (isDecimal(decimal)) return decimal;
    refinementContext.addIssue({ code: 'custom', message: invalidAmountMessage });
    return zod.NEVER;
  }),
});

/** 저장 시 검증이 끝난 업무 입력 */
interface TaskInput extends zod.output<typeof taskValidation> {}

export type { TaskInput };
export { taskValidation };
