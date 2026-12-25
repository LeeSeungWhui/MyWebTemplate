/**
 * 파일명: src/features/settings/passwordValidation.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 비밀번호 변경·일치 여부 검사
 */

import { zod } from '../../lib/schema.ts';
import { passwordField } from '../auth/passwordField.ts';

const passwordValidation = zod
  .object({
    currentPassword: zod
      .string()
      .min(1, '현재 비밀번호를 입력해 주세요.')
      .refine((password) => [...password].length <= 256, '현재 비밀번호는 256자 이하로 입력해 주세요.'),
    newPassword: passwordField('새 비밀번호'),
    confirmation: zod.string(),
  })
  .superRefine(({ currentPassword, newPassword, confirmation }, refinementContext) => {
    if (newPassword && newPassword === currentPassword) {
      refinementContext.addIssue({
        code: 'custom',
        path: ['newPassword'],
        message: '현재 비밀번호와 다른 비밀번호를 입력해 주세요.',
      });
    }
    if (!confirmation || newPassword !== confirmation) {
      refinementContext.addIssue({
        code: 'custom',
        path: ['confirmation'],
        message: '새 비밀번호가 일치하지 않습니다.',
      });
    }
  });

export { passwordValidation };
