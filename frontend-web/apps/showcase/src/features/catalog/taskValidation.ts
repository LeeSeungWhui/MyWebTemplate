/**
 * 파일명: src/features/catalog/taskValidation.ts
 * 작성자: LSH
 * 갱신일: 2026-12-16
 * 설명: 목록 폼 예제의 업무 이름 검사
 */

import { zod } from '../../lib/schema.ts';

const taskValidation = zod.object({
  title: zod
    .string()
    .check(
      zod.trim(),
      zod.minLength(1, '업무 이름을 입력해 주세요.'),
      zod.maxLength(100, '업무 이름은 100자 이하여야 합니다.'),
    ),
});

export { taskValidation };
