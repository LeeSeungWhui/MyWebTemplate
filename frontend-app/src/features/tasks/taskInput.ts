/**
 * 파일명: src/features/tasks/taskInput.ts
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 업무 제목과 금액의 입력 규칙
 */

import { z as zod } from 'zod';
import { hasLength } from '../../lib/hasLength.ts';

const checkTitle = zod.string().trim().refine(hasLength(1, 200)).safeParse;
const checkAmount = zod
  .string()
  .trim()
  .regex(/^-?\d{1,30}(?:\.\d{1,20})?$/)
  .transform((value) => {
    const integral = value.replace(/^(-?)0+(?=\d)/, '$1');
    const amount = integral.includes('.') ? integral.replace(/\.?0+$/, '') : integral;
    return amount === '-0' ? '0' : amount;
  }).safeParse;

export { checkAmount, checkTitle };
