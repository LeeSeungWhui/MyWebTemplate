import { z as zod } from 'zod';
import { hasLength } from '../../lib/hasLength.ts';

export const checkTitle = zod.string().trim().refine(hasLength(1, 200)).safeParse;
export const checkAmount = zod
  .string()
  .trim()
  .regex(/^-?\d{1,30}(?:\.\d{1,20})?$/)
  .transform((value) => {
    const integral = value.replace(/^(-?)0+(?=\d)/, '$1');
    const amount = integral.includes('.') ? integral.replace(/\.?0+$/, '') : integral;
    return amount === '-0' ? '0' : amount;
  }).safeParse;
