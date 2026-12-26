import { z as zod } from 'zod';
import { hasLength } from '../../lib/hasLength.ts';

export const checkEmail = zod.string().trim().max(254).pipe(zod.email()).safeParse;
export const checkName = zod.string().trim().min(2).max(80).safeParse;
export const checkPassword = zod.string().refine(hasLength(8, 256)).safeParse;
