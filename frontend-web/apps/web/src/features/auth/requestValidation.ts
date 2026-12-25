/**
 * 파일명: src/features/auth/requestValidation.ts
 * 작성자: LSH
 * 갱신일: 2026-12-16
 * 설명: 재설정 메일 입력 검사
 */

import { zod } from '../../lib/schema.ts';
import { emailField } from './emailField.ts';

const requestValidation = zod.object({ email: emailField });

export { requestValidation };
