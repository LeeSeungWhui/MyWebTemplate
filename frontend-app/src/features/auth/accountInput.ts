/**
 * 파일명: src/features/auth/accountInput.ts
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 가입·로그인·프로필이 함께 쓰는 계정 입력 규칙
 */

import { z as zod } from 'zod';
import { hasLength } from '../../lib/hasLength.ts';

const checkEmail = zod.string().trim().max(254).pipe(zod.email()).safeParse;
const checkName = zod.string().trim().min(2).max(80).safeParse;
const checkPassword = zod.string().refine(hasLength(8, 256)).safeParse;

export { checkEmail, checkName, checkPassword };
